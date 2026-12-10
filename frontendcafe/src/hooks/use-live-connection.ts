import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import { api } from "@/services/api";

export type GuestScope =
  | { kind: "reservation"; reference: string; code: string }
  | { kind: "order"; name: string; code: string }
  | { kind: "approval"; id: number };
const shared = new Map<string, { socket: Socket; refs: number }>();
function acquire(key: string, auth?: GuestScope | { kind: "public-availability" }) {
  let entry = shared.get(key);
  if (!entry) {
    entry = {
      socket: io(api.socketOrigin(), {
        path: "/api/socket.io",
        transports: ["websocket"],
        withCredentials: true,
        ...(auth ? { auth } : {}),
      }),
      refs: 0,
    };
    shared.set(key, entry);
  }
  entry.refs++;
  const socket = entry.socket;
  return {
    socket,
    release: () => {
      if (--entry!.refs === 0) {
        socket.disconnect();
        shared.delete(key);
      }
    },
  };
}
/** Shared authenticated socket, private guest socket, or public availability SSE. */
export function useLiveConnection(
  refresh: () => void | Promise<void>,
  enabled = true,
  user?: { id: number; role: string } | null,
  guest?: GuestScope,
  eventFilter: "all" | "availability" | "catalog" = "all",
) {
  const scope = guest ? JSON.stringify(guest) : "";
  const userId = user?.id;
  const userRole = user?.role;
  const authenticated = userId !== undefined;
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    let pending = false;
    let queued = false;
    let stopped = false;
    let timer: number | undefined;
    const perform = () => {
      if (stopped || document.hidden) return;
      if (pending) {
        queued = true;
        return;
      }
      const delay = 250 - (Date.now() - last);
      if (delay > 0) {
        if (timer === undefined)
          timer = window.setTimeout(() => {
            timer = undefined;
            perform();
          }, delay);
        return;
      }
      last = Date.now();
      pending = true;
      queued = false;
      Promise.resolve()
        .then(() => ref.current())
        .catch(() => {})
        .finally(() => {
          pending = false;
          if (queued && !stopped) perform();
        });
    };
    const connection = authenticated
      ? acquire(`user:${userId}:${userRole}`)
      : scope
        ? acquire(scope, JSON.parse(scope) as GuestScope)
        : acquire("public:availability", { kind: "public-availability" });
    const socket = connection?.socket;
    const reconnect = (reason: string) => {
      if (reason === "io server disconnect" && (!authenticated || scope) && !stopped)
        socket?.connect();
    };
    socket?.on("disconnect", reconnect);
    socket?.on("connect", perform);
    const onEvent = (event: string) => {
      if (
        eventFilter === "all" ||
        (eventFilter === "availability" && event === "table.availability.changed") ||
        (eventFilter === "catalog" && event === "product.updated")
      )
        perform();
    };
    socket?.onAny(onEvent);
    const stream =
      authenticated || scope || typeof EventSource === "undefined"
        ? null
        : new EventSource(api.liveEventsUrl(), { withCredentials: true });
    if (stream)
      stream.onmessage = (message) => {
        try {
          if (!socket?.connected && JSON.parse(message.data)?.changed) perform();
        } catch {
          /* no-op */
        }
      };
    // Filet de sécurité si le flux est interrompu ; l'actualisation normale reste événementielle.
    const fallback = window.setInterval(perform, scope ? 45000 : 30000);
    if (socket?.connected) perform();
    const onVisible = () => {
      if (!document.hidden) perform();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
      socket?.off("disconnect", reconnect);
      socket?.off("connect", perform);
      socket?.offAny(onEvent);
      connection?.release();
      stream?.close();
      window.clearInterval(fallback);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [enabled, authenticated, userId, userRole, scope, eventFilter]);
}

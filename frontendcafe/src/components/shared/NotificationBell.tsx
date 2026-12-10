import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, ChevronRight, Trash2, Check } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type NotificationRecord, type ConsumptionStatus } from "@/services/api";
import {
  formatDateTime,
  notificationDestination,
  useNotificationNavigation,
  type Destination,
} from "@/lib/notification-navigation";
import { useGuestNotifications } from "@/lib/guest-notifications";

type Role = "gerant" | "serveur" | "barista" | "client";
export function ConsumptionNotice({ item }: { item: ConsumptionStatus }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const remaining = Math.max(0, Math.ceil((new Date(item.dueAt).getTime() - now) / 60000));
  return (
    <p className="rounded-lg border bg-secondary/50 p-2 text-sm" role="status">
      Table {item.tableNumber} ·{" "}
      {remaining === 0
        ? "Nouvelle consommation nécessaire"
        : `Nouvelle consommation dans ${Math.floor(remaining / 60)} h ${remaining % 60} min`}
    </p>
  );
}
type BellItem = {
  id: string | number;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  destination: Destination | null;
};
function BellPanel({
  items,
  count,
  read,
  remove,
  periods = [],
  error = "",
  busy = false,
}: {
  items: BellItem[];
  count: number;
  read: (id?: string | number) => Promise<void>;
  remove?: (target: string | number | "read" | "all") => Promise<void>;
  periods?: ConsumptionStatus[];
  error?: string;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [confirmDelete, setConfirmDelete] = useState<"all" | "read" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { select } = useNotificationNavigation();
  const guest = useGuestNotifications();
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  async function activate(n: BellItem) {
    try {
      if (!n.readAt) await read(n.id);
      close();
      if (n.destination) {
        select(n.destination);
        await navigate({ to: n.destination.path });
        if (n.destination.receiptId) {
          if (n.destination.path === "/suivi" && guest.order)
            await api.downloadGuestReceipt(guest.order, n.destination.receiptId);
          else if (n.destination.path === "/client" && n.destination.id)
            await api.downloadReceipt(Number(n.destination.id), n.destination.receiptId);
        }
      } else toast.info("Cette notification ne possède plus de destination disponible.");
    } catch {
      toast.error("Impossible d’ouvrir la notification. Réessayez.");
    }
  }
  return (
    <div ref={root} className="relative shrink-0">
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        aria-label={`Notifications (${count} non lues)`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="ml-1 rounded-full bg-primary px-1.5 text-primary-foreground">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Button>
      {open && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label="Notifications"
          className="fixed inset-x-3 top-20 z-50 flex max-h-[min(65vh,32rem)] flex-col rounded-xl border bg-background shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(360px,85vw)]"
        >
          <div className="flex items-center justify-between gap-2 border-b p-3">
            <strong>Notifications</strong>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !count}
              onClick={() => void read().catch(() => toast.error("Actualisation impossible."))}
            >
              Tout lire
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 border-b p-2">
            <select
              aria-label="Filtrer les notifications"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded border bg-background p-1 text-sm"
            >
              <option value="all">Toutes</option>
              <option value="unread">Non lues</option>
              <option value="read">Lues</option>
            </select>
            {remove && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy || !items.some((n) => n.readAt)}
                  onClick={() => setConfirmDelete("read")}
                >
                  Supprimer les lues
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy || !items.length}
                  onClick={() => setConfirmDelete("all")}
                >
                  Tout supprimer
                </Button>
              </>
            )}
          </div>
          {confirmDelete && remove && (
            <div
              role="alertdialog"
              aria-label="Confirmer la suppression"
              className="border-b p-3 text-sm"
            >
              <p>
                Supprimer{" "}
                {confirmDelete === "all" ? "toutes les notifications" : "les notifications lues"} ?
                Les données métier sont conservées.
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmDelete(null)}>
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    void remove(confirmDelete)
                      .then(() => setConfirmDelete(null))
                      .catch(() => toast.error("Suppression impossible."));
                  }}
                >
                  Confirmer
                </Button>
              </div>
            </div>
          )}
          <div className="overflow-y-auto overscroll-contain p-3">
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {periods.map((c) => (
              <ConsumptionNotice key={c.tableId} item={c} />
            ))}
            {items.length === 0 && !error && (
              <p className="p-2 text-sm text-muted-foreground">Aucune notification.</p>
            )}
            {items
              .filter((n) => filter === "all" || (filter === "read" ? !!n.readAt : !n.readAt))
              .map((n) => (
                <div key={n.id} className="flex items-start gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void activate(n)}
                    className={`mb-2 flex w-full items-start gap-2 rounded-lg border p-3 text-left text-sm hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring ${n.readAt ? "bg-card" : "bg-secondary/50"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{n.title}</span>
                      <span className="block break-words">{n.message}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatDateTime(n.createdAt)}
                      </span>
                      {!n.readAt && <span className="mt-1 block text-xs font-medium">Non lue</span>}
                    </span>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                  {!n.readAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Marquer comme lue"
                      disabled={busy}
                      onClick={() =>
                        void read(n.id).catch(() => toast.error("Lecture impossible."))
                      }
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  )}
                  {remove && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Supprimer la notification"
                      disabled={busy}
                      onClick={() =>
                        void remove(n.id).catch(() => toast.error("Suppression impossible."))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
export function NotificationBell({ role }: { role: Role | "guest" }) {
  return role === "guest" ? <GuestBell /> : <AccountBell role={role} />;
}
function GuestBell() {
  const { booking, order, approval, notes, read, removeNotes } = useGuestNotifications();
  if (!booking && !order && !approval) return null;
  return (
    <BellPanel
      items={notes}
      count={notes.filter((n) => !n.readAt).length}
      read={async (id) => read(id === undefined ? undefined : String(id))}
      remove={async (target) => removeNotes(String(target))}
    />
  );
}
function AccountBell({ role }: { role: Role }) {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consumption, setConsumption] = useState<ConsumptionStatus[]>([]);
  const seen = useRef<Set<number> | null>(null);
  const request = useRef(0);
  const lock = useRef(false);
  const refresh = useCallback(async () => {
    const seq = ++request.current;
    const [list, unread, periods] = await Promise.allSettled([
      api.notificationsFor(role),
      api.notificationsCountFor(role),
      role === "barista" ? Promise.resolve([]) : api.consumptionStatus(),
    ]);
    if (seq !== request.current) return;
    if (list.status === "fulfilled") {
      if (seen.current) {
        for (const item of list.value)
          if (!item.readAt && !seen.current.has(item.id)) toast.info(item.title);
      }
      seen.current = new Set(list.value.map((n) => n.id));
      setItems(list.value);
    }
    if (unread.status === "fulfilled") setCount(unread.value.count);
    if (periods.status === "fulfilled") setConsumption(periods.value);
    setError(
      list.status === "rejected" || unread.status === "rejected"
        ? "Notifications temporairement indisponibles."
        : "",
    );
  }, [role]);
  useEffect(() => {
    const generation = request;
    void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh]);
  useLiveUpdates(refresh);
  async function read(id?: string | number) {
    if (lock.current) throw new Error("Action en cours");
    lock.current = true;
    setBusy(true);
    try {
      await api.readFor(role, id === undefined ? undefined : Number(id));
      request.current++;
      setItems((old) =>
        old.map((n) =>
          id === undefined || n.id === id
            ? { ...n, readAt: n.readAt ?? new Date().toISOString() }
            : n,
        ),
      );
      setCount((old) => (id === undefined ? 0 : Math.max(0, old - 1)));
      void refresh();
    } catch (e) {
      setError("Impossible de marquer comme lu.");
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function remove(target: string | number) {
    if (lock.current) throw new Error("Action en cours");
    lock.current = true;
    setBusy(true);
    try {
      await api.deleteNotifications(
        role,
        target === "all" || target === "read" ? target : Number(target),
      );
      request.current++;
      setItems((old) =>
        old.filter((n) =>
          target === "all" ? false : target === "read" ? !n.readAt : n.id !== Number(target),
        ),
      );
      await refresh();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <BellPanel
      items={items.map((n) => ({ ...n, destination: notificationDestination(role, n) }))}
      count={count}
      read={read}
      remove={remove}
      periods={consumption}
      error={error}
      busy={busy}
    />
  );
}

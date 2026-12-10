import { useCallback, useEffect, useRef, useState } from "react";
import { api, type OrderApproval } from "@/services/api";
import { useStore } from "@/lib/store";
import { useLiveUpdates } from "@/hooks/use-live-updates";
export function useMyApprovals(enabled: boolean) {
  const { user } = useStore();
  const identity = user?.id ?? null;
  const owner = useRef(identity);
  const [rows, setRows] = useState<OrderApproval[]>([]);
  const [loadedOwner, setLoadedOwner] = useState<number | null>(identity);
  const [error, setError] = useState("");
  const seq = useRef(0);
  if (owner.current !== identity) {
    owner.current = identity;
    seq.current++;
  }
  const refresh = useCallback(async () => {
    if (!enabled || typeof api.myApprovals !== "function") return;
    const current = ++seq.current;
    try {
      const next = await api.myApprovals();
      if (current === seq.current) {
        setRows(next);
        setLoadedOwner(identity);
        setError("");
      }
    } catch {
      if (current === seq.current) setError("Demandes de validation temporairement indisponibles.");
    }
  }, [enabled, identity]);
  useEffect(() => {
    const generation = seq;
    setRows([]);
    setError("");
    if (enabled) void refresh();
    return () => {
      generation.current++;
    };
  }, [enabled, identity, refresh]);
  useLiveUpdates(refresh, enabled);
  return { rows: loadedOwner === identity ? rows : [], error, refresh, setRows };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { resourceAttributes, formatDateTime } from "@/lib/notification-navigation";
import { toast } from "sonner";
export function TablePresenceRequests() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.pendingPresence>>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const lock = useRef(false);
  const refresh = useCallback(async () => {
    try {
      setRows(await api.pendingPresence());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Demandes indisponibles.");
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useLiveUpdates(refresh);
  async function decide(id: number, accept: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(id);
    try {
      const r = await api.decidePresence(id, accept);
      toast.success(r.status === "approved" ? "Présence confirmée." : "Demande refusée.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Décision impossible.");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  return (
    <section className="mb-4 rounded-2xl border bg-card p-4 space-y-3">
      <h2 className="font-serif text-xl font-semibold">
        Demandes d’accès aux tables ({rows.length})
      </h2>
      <p className="text-sm text-muted-foreground">
        Acceptez uniquement si la personne est réellement présente à cette table. Aucune adresse à
        ressaisir.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!rows.length && !error && (
        <p className="text-sm text-muted-foreground">Aucune demande en attente.</p>
      )}
      {rows.map((r) => (
        <article
          key={r.id}
          {...resourceAttributes("table-access", r.id)}
          className="rounded-xl border p-3 space-y-2"
        >
          <p className="font-semibold">
            Table {r.tableNumber} · {r.customerName}
          </p>
          <p className="text-sm break-all">{r.email}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</p>
          <div className="flex gap-2">
            <Button disabled={busy !== null} onClick={() => void decide(r.id, true)}>
              Accepter
            </Button>
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() => void decide(r.id, false)}
            >
              Refuser
            </Button>
          </div>
        </article>
      ))}
    </section>
  );
}

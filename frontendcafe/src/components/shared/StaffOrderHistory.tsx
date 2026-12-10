import { useCallback, useEffect, useState } from "react";
import { api, type StaffHistoryRow } from "@/services/api";
import { Button } from "@/components/ui/button";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { formatDateTime } from "@/lib/notification-navigation";
import { orderStatusLabels } from "@/data/mock";
export function StaffOrderHistory({ onChange }: { onChange?: () => void | Promise<void> } = {}) {
  const [open, setOpen] = useState(false),
    [rows, setRows] = useState<StaffHistoryRow[]>([]),
    [archived, setArchived] = useState(false),
    [status, setStatus] = useState(""),
    [table, setTable] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    if (!open) return;
    try {
      setRows(await api.staffHistory());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Historique indisponible");
    }
  }, [open]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useLiveUpdates(refresh, open);
  async function change(id?: number, restore = false) {
    if (busy) return;
    if (
      id === undefined &&
      !window.confirm(
        "Les commandes terminées seront retirées de votre liste active. Elles resteront disponibles dans l’historique et les statistiques financières. Continuer ?",
      )
    )
      return;
    setBusy(true);
    try {
      await api.archiveStaffOrder(id, restore);
      await refresh();
      await onChange?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      !!r.archivedAt === archived &&
      (!status || r.status === status) &&
      (!table || String(r.tableNumber) === table) &&
      (!from ||
        new Date(r.createdAt).toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" }) >= from) &&
      (!to ||
        new Date(r.createdAt).toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" }) <= to),
  );
  return (
    <section className="my-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Commandes terminées</h2>
        <Button variant="outline" onClick={() => setOpen((v) => !v)}>
          {open ? "Fermer" : "Historique et nettoyage"}
        </Button>
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-muted-foreground">
            Archivage individuel : les commandes et leurs données financières restent conservées.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant={archived ? "outline" : "default"} onClick={() => setArchived(false)}>
              À archiver ({rows.filter((r) => !r.archivedAt).length})
            </Button>
            <Button variant={archived ? "default" : "outline"} onClick={() => setArchived(true)}>
              Archivées
            </Button>
            <Button
              variant="outline"
              disabled={busy || !rows.some((r) => !r.archivedAt)}
              onClick={() => void change()}
            >
              Nettoyer les commandes terminées
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Statut"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded border bg-background p-1"
            >
              <option value="">Tous les statuts</option>
              {["servie", "payee", "annulee"].map((s) => (
                <option key={s} value={s}>
                  {orderStatusLabels[s as keyof typeof orderStatusLabels] ?? s}
                </option>
              ))}
            </select>
            <input
              className="rounded border p-1"
              placeholder="Table"
              value={table}
              onChange={(e) => setTable(e.target.value)}
            />
            <label>
              Du <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              Au <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="max-h-96 overflow-auto">
            {visible.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm"
              >
                <span>
                  <b>{r.reference}</b> · Table {r.tableNumber} ·{" "}
                  {orderStatusLabels[r.status as keyof typeof orderStatusLabels] ?? r.status}
                  <small className="block">{formatDateTime(r.createdAt)}</small>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void change(r.id, archived)}
                >
                  {archived ? "Restaurer" : "Archiver"}
                </Button>
              </div>
            ))}
            {!visible.length && <p className="p-2 text-sm">Aucune commande.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

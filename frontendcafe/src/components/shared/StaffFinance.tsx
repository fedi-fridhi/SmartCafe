import { useCallback, useEffect, useRef, useState } from "react";
import { api, type StaffPaymentRow, type StaffPaymentDetail } from "@/services/api";
import { Button } from "@/components/ui/button";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { formatDateTime } from "@/lib/notification-navigation";
const day = (d: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  return ["year", "month", "day"].map((k) => parts.find((p) => p.type === k)?.value).join("-");
};
const shift = (d: string, n: number) => {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const money = (n: unknown) => Number(n ?? 0).toFixed(2) + " DT";
export function StaffFinance({ manager = false }: { manager?: boolean }) {
  const today = day(new Date());
  const [from, setFrom] = useState(today),
    [to, setTo] = useState(today),
    [method, setMethod] = useState(""),
    [employee, setEmployee] = useState<number | undefined>(),
    [rows, setRows] = useState<StaffPaymentRow[]>([]),
    [payments, setPayments] = useState<StaffPaymentDetail[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [orderCount, setOrderCount] = useState(0);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++sequence.current;
    setBusy(true);
    try {
      const r = await api.staffPayments(
        from,
        to,
        manager ? employee : undefined,
        method || undefined,
      );
      if (seq === sequence.current) {
        setRows(r.rows);
        setPayments(r.payments);
        setOrderCount(r.overallOrders);
        setError("");
      }
    } catch (e) {
      if (seq === sequence.current)
        setError(e instanceof Error ? e.message : "Encaissements indisponibles");
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }, [from, to, employee, method, manager]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useLiveUpdates(refresh);
  const sum = (key: keyof StaffPaymentRow) => rows.reduce((a, r) => a + Number(r[key] ?? 0), 0);
  const principal = sum("principal"),
    tips = sum("tips"),
    refunds = sum("refunds"),
    refundedTips = sum("refundedTips");
  function period(p: string) {
    const d = new Date(today + "T12:00:00Z");
    setTo(p === "yesterday" ? shift(today, -1) : today);
    setFrom(
      p === "week"
        ? shift(today, -((d.getUTCDay() + 6) % 7))
        : p === "month"
          ? today.slice(0, 7) + "-01"
          : p === "yesterday"
            ? shift(today, -1)
            : today,
    );
  }
  return (
    <section
      className="space-y-4 rounded-xl border bg-card p-4"
      aria-label={manager ? "Encaissements par employé" : "Mes encaissements"}
    >
      <h2 className="text-xl font-semibold">
        {manager ? "Encaissements par employé" : "Mes encaissements"}
      </h2>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["today", "Aujourd’hui"],
            ["yesterday", "Hier"],
            ["week", "Cette semaine"],
            ["month", "Ce mois"],
          ] as const
        ).map(([p, l]) => (
          <Button key={p} variant="outline" size="sm" onClick={() => period(p)}>
            {l}
          </Button>
        ))}
        <label className="text-sm">
          Du{" "}
          <input
            className="rounded border bg-background p-1"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Au{" "}
          <input
            className="rounded border bg-background p-1"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <select
          className="rounded border bg-background p-1"
          aria-label="Moyen de paiement"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          <option value="">Tous les moyens</option>
          <option value="especes">Espèces</option>
          <option value="carte_sur_place">Carte TPE</option>
          <option value="carte_sandbox">Carte historique</option>
        </select>
        {employee && (
          <Button variant="outline" onClick={() => setEmployee(undefined)}>
            Tous les employés
          </Button>
        )}
        <Button variant="outline" onClick={() => void refresh()}>
          Actualiser
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {busy && <p role="status">Chargement…</p>}
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {[
          ["Consommations encaissées", money(principal)],
          ["Espèces hors pourboires", money(sum("cash"))],
          ["Carte TPE hors pourboires", money(sum("card"))],
          ["Pourboires reçus", money(tips)],
          ["Total reçu", money(principal + tips)],
          ["Remboursements effectués", money(refunds + refundedTips)],
          ["Net traité", money(principal + tips - refunds - refundedTips)],
          ["Paiements / commandes", `${sum("payments")} / ${orderCount}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-lg border p-3">
            <p className="text-sm text-muted-foreground">{l}</p>
            <strong className="text-xl tabular-nums">{v}</strong>
          </div>
        ))}
      </div>
      {manager && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {[
                  "Employé",
                  "Paiements",
                  "Commandes",
                  "Espèces",
                  "TPE",
                  "Total reçu",
                  "Pourboires",
                  "Remboursements",
                  "Dernier encaissement",
                ].map((x) => (
                  <th key={x} className="p-2 text-left">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employeeId} className="border-t">
                  <td className="p-2">
                    <Button variant="link" onClick={() => setEmployee(r.employeeId)}>
                      {r.employeeName}
                    </Button>
                  </td>
                  <td>{r.payments}</td>
                  <td>{r.orders}</td>
                  <td>{money(r.cash)}</td>
                  <td>{money(r.card)}</td>
                  <td>{money(Number(r.principal) + Number(r.tips))}</td>
                  <td>{money(r.tips)}</td>
                  <td>{money(Number(r.refunds) + Number(r.refundedTips))}</td>
                  <td>{r.lastPayment ? formatDateTime(r.lastPayment) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3 className="font-semibold">Historique (500 opérations les plus récentes)</h3>
      <p className="text-xs text-muted-foreground">
        Les pourboires sont séparés du chiffre d’affaires. Un remboursement est attribué à l’employé
        qui l’a enregistré. Les anciennes cartes de test sont isolées du TPE.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {[
                "Date",
                "Paiement / commande",
                "Table",
                "Client",
                "Employé",
                "Moyen",
                "Consommation",
                "Pourboire",
                "Total",
                "Espèces remises",
                "Monnaie",
                "Statut",
              ].map((x) => (
                <th key={x} className="p-2 text-left">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-2">{formatDateTime(p.createdAt)}</td>
                <td>
                  SC-R-{p.id}
                  <br />
                  {p.reference}
                </td>
                <td>{p.tableNumber}</td>
                <td>{p.customerName}</td>
                <td>{p.employeeName}</td>
                <td>
                  {p.method}
                  {p.tpeReference && <small className="block">{p.tpeReference}</small>}
                </td>
                <td>{money(p.amount)}</td>
                <td>{money(p.tip)}</td>
                <td>{money(Number(p.amount) + Number(p.tip))}</td>
                <td>{p.cashReceived == null ? "—" : money(p.cashReceived)}</td>
                <td>{p.cashChange == null ? "—" : money(p.cashChange)}</td>
                <td>{p.kind === "refund" ? "Remboursement" : "Confirmé"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!payments.length && !busy && (
          <p className="p-3 text-sm">Aucun encaissement pour cette période.</p>
        )}
      </div>
    </section>
  );
}

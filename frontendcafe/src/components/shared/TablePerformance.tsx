import { useEffect, useState } from "react";
import { api } from "@/services/api";
import { formatPrice } from "@/lib/store";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function TablePerformance() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(new Date());
  const [from, setFrom] = useState(today),
    [to, setTo] = useState(today);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.tablePerformance>>>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setRows([]);
    setError("");
    if (from && to)
      void api
        .tablePerformance(from, to)
        .then((r) => {
          if (active) setRows(r);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [from, to]);
  return (
    <details className="my-4 rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Performance par table</summary>
      <div className="my-3 flex flex-wrap gap-2">
        {[
          [1, "Jour"],
          [7, "7 jours"],
          [30, "30 jours"],
        ].map(([days, label]) => (
          <Button
            key={days}
            size="sm"
            variant="outline"
            onClick={() => {
              const d = new Date(today + "T12:00:00Z");
              d.setUTCDate(d.getUTCDate() - Number(days) + 1);
              setFrom(d.toISOString().slice(0, 10));
              setTo(today);
            }}
          >
            {label}
          </Button>
        ))}
        <label>
          Du
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Au
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {[
                "Table",
                "Réservations",
                "Couverts",
                "Commandes",
                "Ventes nettes",
                "Encaissements bruts",
                "Remboursements",
                "Encaissements nets",
                "Coût des ventes",
                "Marge brute",
                "Pourboires",
                "Panier moyen",
                "Occupation %",
                "Durée moy. (min)",
              ].map((h) => (
                <th key={h} className="p-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.tableNumber} className="border-t">
                {[
                  r.tableNumber,
                  r.bookings,
                  r.bookedGuests,
                  r.orders,
                  formatPrice(Number(r.revenue)),
                  formatPrice(Number(r.receipts)),
                  formatPrice(Number(r.refunds)),
                  formatPrice(Number(r.netReceipts)),
                  r.costOfGoods == null ? "Non renseigné" : formatPrice(Number(r.costOfGoods)),
                  r.grossProfit == null ? "—" : formatPrice(Number(r.grossProfit)),
                  formatPrice(Number(r.tips)),
                  r.averageBasket == null ? "—" : formatPrice(Number(r.averageBasket)),
                  `${Number(r.occupancyRate || 0)} %`,
                  r.averageOccupationMinutes == null ? "—" : Number(r.averageOccupationMinutes),
                ].map((v, i) => (
                  <td key={i} className="p-2">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm">
        Les ventes sont reconnues au règlement complet, avec leurs coûts historiques sur la même
        période. Les remboursements diminuent les ventes à leur date, sans réintégrer les coûts de
        produits consommés. Les encaissements (y compris partiels) sont présentés séparément, hors
        pourboires. Sans coût historique renseigné, la marge brute n’est pas calculée. Ce n’est pas
        le bénéfice net. Les pourboires sont affichés séparément. Le taux d’occupation utilise les
        départs enregistrés et les horaires du café.
      </p>
    </details>
  );
}

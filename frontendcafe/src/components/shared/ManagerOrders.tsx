import { useEffect, useState } from "react";
import { api, type OrderRecord } from "@/services/api";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { formatPrice } from "@/lib/store";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationNavigation,
} from "@/lib/notification-navigation";
import { orderStatusLabels } from "@/data/mock";
import { ManagerApprovals } from "./OrderApprovals";
import { ReceiptButton } from "./ReceiptButton";
export function ManagerOrders({ payments = false }: { payments?: boolean }) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { selection } = useNotificationNavigation();
  async function refresh() {
    try {
      setOrders(await api.getOrders());
      setError("");
    } catch {
      setError("Commandes indisponibles.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useLiveUpdates(refresh);
  const rows = orders.filter((o) => !payments || o.paymentStatus !== "non_paye");
  return (
    <section className="space-y-3">
      {!payments && <ManagerApprovals />}
      <h2 className="text-xl font-semibold">{payments ? "Paiements enregistrés" : "Commandes"}</h2>
      {loading && <p>Chargement…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading &&
        selection?.path === "/gerant" &&
        selection.resource === "order" &&
        selection.id &&
        !rows.some((o) => String(o.id) === selection.id) && (
          <p role="status">Cette commande n’est plus disponible.</p>
        )}
      {!loading && !rows.length && <p>Aucun résultat.</p>}
      {rows.map((o) => (
        <article
          key={o.id}
          {...resourceAttributes("order", o.id)}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
        >
          <div>
            <strong>
              {o.reference} · Table {o.tableId}
            </strong>
            <p className="text-sm">
              {orderStatusLabels[o.status]} · {formatDateTime(o.createdAt)}
            </p>
            <p className="text-sm">
              {o.items.map((i) => `${i.quantity} × ${i.productName}`).join(", ")}
            </p>
          </div>
          <div>
            <p>
              {formatPrice(o.total)} · {o.paymentStatus.replaceAll("_", " ")}
            </p>
            {o.paymentStatus !== "non_paye" && <ReceiptButton orderId={o.id} />}
          </div>
        </article>
      ))}
    </section>
  );
}

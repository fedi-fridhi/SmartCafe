import { StaffOrderHistory } from "@/components/shared/StaffOrderHistory";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationFocus,
} from "@/lib/notification-navigation";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Coffee, RefreshCw, Clock3, CheckCircle2, ChefHat } from "lucide-react";
import { toast } from "sonner";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { Button } from "@/components/ui/button";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api } from "@/services/api";

export const Route = createFileRoute("/barista")({
  head: () => ({ meta: [{ title: "Barista — SmartCafé" }] }),
  component: () => (
    <RoleGuard role="barista">
      <BaristaBoard />
    </RoleGuard>
  ),
});

const lanes = [
  { status: "en_attente", title: "Reçues", next: "acceptee", action: "Accepter", icon: Clock3 },
  {
    status: "acceptee",
    title: "À préparer",
    next: "en_preparation",
    action: "Commencer",
    icon: Clock3,
  },
  {
    status: "en_preparation",
    title: "En préparation",
    next: "prete",
    action: "Marquer prête",
    icon: Coffee,
  },
] as const;

export function BaristaBoard() {
  const target = useNotificationFocus("/barista");
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof api.kitchen>>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const requestSequence = useRef(0);
  async function refresh() {
    const seq = ++requestSequence.current;
    try {
      const kitchen = await api.kitchen();
      if (seq === requestSequence.current) {
        setOrders(kitchen);
        setError(null);
      }
    } catch (failure) {
      if (seq === requestSequence.current)
        setError(failure instanceof Error ? failure.message : "Actualisation incomplète");
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useLiveUpdates(refresh);
  async function advance(id: number, status: "acceptee" | "en_preparation" | "prete") {
    if (busy !== null) return;
    setBusy(id);
    try {
      await api.updateOrderStatus(id, status);
      toast.success("Commande mise à jour");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Transition impossible");
      await refresh();
    } finally {
      setBusy(null);
    }
  }
  return (
    <main className="min-h-screen bg-[#f8f5ef] px-4 py-8 text-[#322419] md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-[#302118] px-6 py-7 text-white shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-[.25em] text-amber-200">
            <ChefHat className="h-5 w-5" /> Station Barista
          </div>
          <h1 className="mt-2 font-serif text-4xl">Préparation des commandes</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => void refresh()}>
            <RefreshCw className="mr-1 h-4 w-4" /> Actualiser
          </Button>
        </div>
      </header>
      <div className="mx-auto max-w-7xl">
        <StaffOrderHistory />
      </div>
      {target?.id && !orders.some((o) => String(o.id) === target.id) && (
        <p className="mx-auto max-w-7xl" role="status">
          Cette commande n’est plus dans la file de préparation.
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="mx-auto mb-4 max-w-7xl rounded-xl border border-red-300 bg-red-50 p-4 text-red-700"
        >
          {error}
        </div>
      )}
      <section className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3">
        {lanes.map((lane) => {
          const cards = orders.filter((o) => o.status === lane.status);
          return (
            <div
              key={lane.status}
              className="min-h-[320px] rounded-[1.6rem] border border-[#e9dfd2] bg-white/80 p-4 shadow-sm"
            >
              <h2 className="mb-5 flex items-center justify-between font-semibold">
                <span className="flex items-center gap-2">
                  <lane.icon className="h-5 w-5 text-[#98734f]" />
                  {lane.title}
                </span>
                <span className="rounded-full bg-[#f1e7d9] px-3 py-1 text-xs">{cards.length}</span>
              </h2>
              {cards.length === 0 && (
                <p className="rounded-xl border border-dashed border-[#e2d7ca] p-7 text-center text-sm text-[#8c7c6c]">
                  Aucune commande dans cette étape
                </p>
              )}
              <div className="space-y-3">
                {cards.map((order) => (
                  <article
                    key={order.id}
                    {...resourceAttributes("order", order.id)}
                    className="rounded-2xl border border-[#e9dfd2] bg-white p-4 shadow-sm"
                  >
                    <div className="flex justify-between gap-2">
                      <strong title={order.reference}>
                        {order.customerName?.trim() || "Client anonyme"}
                      </strong>
                      <span className="rounded-full bg-[#f4ebe0] px-2 py-1 text-xs">
                        Table {order.tableNumber ?? order.tableId}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#998575]">{formatDateTime(order.createdAt)}</p>
                    <ul className="my-4 space-y-1 border-y border-[#eee4d9] py-3 text-sm">
                      {order.items.map((item, index) => (
                        <li key={`${item.productId}-${index}`} className="flex justify-between">
                          <span>{item.productName}</span>
                          <b>× {item.quantity}</b>
                        </li>
                      ))}
                    </ul>
                    <Button
                      className="w-full"
                      disabled={busy !== null}
                      onClick={() => void advance(order.id, lane.next)}
                    >
                      {busy === order.id ? "Enregistrement…" : lane.action}
                    </Button>
                  </article>
                ))}
              </div>
            </div>
          );
        })}
      </section>
      <div className="mx-auto mt-5 max-w-7xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
        <h2 className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-5 w-5" /> Prêtes pour le service ·{" "}
          {orders.filter((o) => o.status === "prete").length}
        </h2>
        <ul className="mt-3 space-y-1 text-sm">
          {orders
            .filter((o) => o.status === "prete")
            .map((o) => (
              <li key={o.id} {...resourceAttributes("order", o.id)}>
                <span title={o.reference}>{o.customerName?.trim() || "Client anonyme"}</span> ·
                Table {o.tableNumber ?? o.tableId}
              </li>
            ))}
        </ul>
      </div>
    </main>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle, RoleGuard, StatusPill } from "@/components/shared/RoleGuard";
import { formatPrice } from "@/lib/store";
import { api, type OrderRecord, type ReservationRecord } from "@/services/api";
import { orderStatusLabels, reservationStatusLabels } from "@/data/mock";

export const Route = createFileRoute("/client")({
  head: () => ({ meta: [{ title: "Espace client — SmartCafé" }, { name: "description", content: "Vos réservations, commandes et points fidélité SmartCafé." }] }),
  component: () => <RoleGuard role="client"><ClientSpace /></RoleGuard>,
});

function ClientSpace() {
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      const [myReservations, myOrders] = await Promise.all([api.getMyReservations(), api.getMyOrders()]);
      setReservations(myReservations);
      setOrders(myOrders);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger votre espace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void reload(); }, []);

  async function cancelReservation(id: number) {
    try {
      const updated = await api.cancelMyReservation(id);
      setReservations((items) => items.map((item) => item.id === id ? updated : item));
    } catch {
      setError("Cette réservation ne peut pas être annulée.");
    }
  }

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-24 text-center">Chargement de votre espace…</div>;
  if (error) return <div className="mx-auto max-w-5xl px-4 py-24 text-center"><p role="alert" className="text-destructive">{error}</p><Button className="mt-4" onClick={() => void reload()}>Réessayer</Button></div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageTitle title="Mon espace Client" subtitle="Vos données personnelles SmartCafé." />
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      <Tabs defaultValue="reservations">
        <TabsList><TabsTrigger value="reservations">Réservations</TabsTrigger><TabsTrigger value="commandes">Commandes</TabsTrigger></TabsList>
        <TabsContent value="reservations" className="mt-4 space-y-3">
          {reservations.length === 0 && <p className="text-muted-foreground">Aucune réservation rattachée à ce compte.</p>}
          {reservations.map((r) => {
            const date = new Date(r.startsAt);
            return <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-soft">
              <div><p className="font-semibold">{date.toLocaleDateString("fr-FR")} à {date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</p><p className="text-sm text-muted-foreground">Table {r.tableId} · {r.partySize} pers. · {r.reference}</p></div>
              <div className="flex items-center gap-2"><StatusPill status={r.status} label={reservationStatusLabels[r.status] ?? r.status} />{["en_attente", "confirmee"].includes(r.status) && <Button size="sm" variant="outline" onClick={() => void cancelReservation(r.id)}>Annuler</Button>}</div>
            </div>;
          })}
        </TabsContent>
        <TabsContent value="commandes" className="mt-4 space-y-3">
          {orders.length === 0 && <p className="text-muted-foreground">Aucune commande rattachée à ce compte.</p>}
          {orders.map((order) => <div key={order.id} className="flex items-center justify-between rounded-2xl bg-card p-4 shadow-soft"><div><p className="font-semibold">Commande {order.reference}</p><p className="text-sm text-muted-foreground">{order.items.map((item) => `${item.quantity}× ${item.productName}`).join(", ")}</p></div><div className="text-right"><p className="font-semibold">{formatPrice(order.total)}</p><StatusPill status={order.status} label={orderStatusLabels[order.status] ?? order.status} /></div></div>)}
        </TabsContent>
      </Tabs>
    </div>
  );
}

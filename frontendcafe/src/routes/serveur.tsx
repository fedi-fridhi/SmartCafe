import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle, RoleGuard, StatusPill } from "@/components/shared/RoleGuard";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { api } from "@/services/api";
import { orderStatusLabels, reservationStatusLabels, tableStatusLabels, type OrderStatus } from "@/data/mock";

export const Route = createFileRoute("/serveur")({
  head: () => ({
    meta: [
      { title: "Espace serveur — SmartCafé" },
      { name: "description", content: "Gestion des tables, réservations et commandes en salle." },
      { property: "og:title", content: "Espace serveur — SmartCafé" },
      { property: "og:description", content: "Tables, réservations et commandes." },
    ],
  }),
  component: () => <RoleGuard role="serveur"><ServerSpace /></RoleGuard>,
});

const flow: OrderStatus[] = ["en_attente", "en_preparation", "servie", "payee"];
function ServerSpace() {
  const { tables, reservations, orders, setOrders, setTables, products } = useStore();
  const [selectedTable, setSelectedTable] = useState("");
  const [draftItems, setDraftItems] = useState<Record<string, number>>({});
  async function submitOrder() {
    if (!selectedTable || !Object.keys(draftItems).length) return;
    try {
      const created = await api.createOrder({ tableId: Number(selectedTable), items: Object.entries(draftItems).map(([productId, quantity]) => ({ productId, quantity })) });
      setOrders((all) => [...all, { id: String(created.id), tableId: String(created.tableId), clientName: `Table ${created.tableId}`, items: created.items.map((item) => ({ productId: item.productId, qty: item.quantity })), status: created.status, createdAt: new Date(created.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) }]);
      setDraftItems({});
    } catch { toast.error("Impossible de créer la commande."); }
  }
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageTitle title="Espace serveur" subtitle="Tables et réservations du service." />
      <Tabs defaultValue="commandes">
        <TabsList><TabsTrigger value="commandes">Commandes</TabsTrigger><TabsTrigger value="tables">Tables</TabsTrigger><TabsTrigger value="reservations">Réservations</TabsTrigger></TabsList>
        <TabsContent value="commandes" className="mt-4 space-y-3">
          <div className="rounded-2xl bg-card p-4 shadow-soft">
            <div className="flex flex-wrap gap-2">
              <select className="rounded-md border bg-background px-3" value={selectedTable} onChange={(event) => setSelectedTable(event.target.value)}><option value="">Choisir une table</option>{tables.filter((table) => table.status !== "indisponible").map((table) => <option key={table.id} value={table.id}>T{table.number} · {table.zone}</option>)}</select>
              {products.filter((product) => product.available).map((product) => <Button key={product.id} size="sm" variant="outline" onClick={() => setDraftItems((items) => ({ ...items, [product.id]: (items[product.id] ?? 0) + 1 }))}>{product.name} (+)</Button>)}
              <Button onClick={() => void submitOrder()} disabled={!selectedTable || !Object.keys(draftItems).length}>Créer la commande</Button>
            </div>
          </div>
          {orders.filter((o) => o.status !== "payee").map((o) => {
            const nextS = flow[flow.indexOf(o.status) + 1];
            return (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-soft">
                <div><p className="font-semibold">Table {o.tableId?.replace(/^t/, "")} · {o.createdAt}</p><p className="text-sm text-muted-foreground">{o.items.map((i) => `${i.qty}× ${products.find((p) => p.id === i.productId)?.name}`).join(", ")}</p></div>
                <div className="flex items-center gap-2">
                  <StatusPill status={o.status} label={orderStatusLabels[o.status]} />
                  {nextS && <Button size="sm" onClick={() => void api.updateOrderStatus(Number(o.id), nextS).then((updated) => setOrders((all) => all.map((x) => x.id === o.id ? { ...x, status: updated.status } : x)))}>→ {orderStatusLabels[nextS]}</Button>}
                </div>
              </div>
            );
          })}
        </TabsContent>
        <TabsContent value="tables" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {(["Salle", "Terrasse"] as const).map((zone) => <div key={zone} className="col-span-full"><h3 className="mb-2 text-lg font-semibold">{zone}</h3><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">{tables.filter((t) => t.zone.toLowerCase() === zone.toLowerCase()).map((t) => (
            <div key={t.id} className="rounded-2xl bg-card p-4 text-left shadow-soft">
              <p className="font-display text-2xl font-semibold">T{t.number}</p>
              <p className="mb-2 text-xs text-muted-foreground">{t.seats} places · {t.zone}</p>
              <StatusPill status={t.status} label={tableStatusLabels[t.status]} />
              <select className="mt-3 w-full rounded-md border bg-background px-2 py-1 text-xs" value={t.status} onChange={(event) => void api.updateTableOperationalStatus(Number(t.id), event.target.value as "libre" | "occupee" | "en_nettoyage").then((updated) => setTables((all) => all.map((item) => item.id === t.id ? { ...item, status: updated.status } : item))).catch(() => toast.error("Impossible de modifier l'état de la table."))}><option value="libre">Libre</option><option value="occupee">Occupée</option><option value="en_nettoyage">En nettoyage</option></select>
            </div>
          ))}</div></div>)}
        </TabsContent>
        <TabsContent value="reservations" className="mt-4 space-y-3">
          {reservations.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-soft">
              <div><p className="font-semibold">{r.clientName}</p><p className="text-sm text-muted-foreground">{r.date} {r.time} · Table {r.tableId} · {r.people} pers.</p>{r.reference && <p className="text-xs text-muted-foreground">{r.reference}</p>}</div>
              <div className="flex items-center gap-2">
                <StatusPill status={r.status} label={reservationStatusLabels[r.status]} />
              </div>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

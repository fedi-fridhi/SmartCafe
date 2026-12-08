import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Coffee, RefreshCw, Clock3, CheckCircle2, ChefHat, Bell } from "lucide-react";
import { toast } from "sonner";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { Button } from "@/components/ui/button";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api } from "@/services/api";

export const Route = createFileRoute("/barista")({
  head: () => ({ meta: [{ title: "Barista — SmartCafé" }] }),
  component: () => <RoleGuard role="barista"><BaristaBoard /></RoleGuard>,
});

const lanes = [
  { status: "en_attente", title: "Reçues", next: "acceptee", action: "Accepter", icon: Clock3 },
  { status: "acceptee", title: "À préparer", next: "en_preparation", action: "Commencer", icon: Clock3 },
  { status: "en_preparation", title: "En préparation", next: "prete", action: "Marquer prête", icon: Coffee },

] as const;

function BaristaBoard() {
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof api.kitchen>>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  async function refresh() {
    try {
      const [kitchenOrders, countRes] = await Promise.all([api.kitchen(), api.baristaNotificationCount().catch(() => ({ count: 0 }))]);
      setOrders(kitchenOrders);
      setUnreadAlerts(countRes.count);
      setError(null);
    }
    catch (e) { setError(e instanceof Error ? e.message : "Commandes indisponibles"); }
  }
  async function markAlertsRead() {
    try { await api.readAllBaristaNotifications(); setUnreadAlerts(0); } catch { /* ignore */ }
  }
  useEffect(() => {
    void refresh();

  }, []);
  useLiveUpdates(refresh);
  async function advance(id: number, status: "acceptee" | "en_preparation" | "prete") {
    if (busy !== null) return;
    setBusy(id);
    try { await api.updateOrderStatus(id, status); toast.success("Commande mise à jour"); await refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Transition impossible"); await refresh(); }
    finally { setBusy(null); }
  }
  return <main className="min-h-screen bg-[#f8f5ef] px-4 py-8 text-[#322419] md:px-8">
    <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-[#302118] px-6 py-7 text-white shadow-xl">
      <div><div className="flex items-center gap-2 text-xs uppercase tracking-[.25em] text-amber-200"><ChefHat className="h-5 w-5"/> Station Barista</div><h1 className="mt-2 font-serif text-4xl">Préparation des commandes</h1></div>
      <div className="flex items-center gap-2">{unreadAlerts > 0 && <Button variant="secondary" onClick={() => void markAlertsRead()}><Bell className="mr-1 h-4 w-4"/> {unreadAlerts} alerte(s)</Button>}<Button variant="secondary" onClick={() => void refresh()}><RefreshCw className="mr-1 h-4 w-4"/> Actualiser</Button><Link to="/serveur" className="rounded-lg border border-white/30 px-3 py-2 text-sm">Service</Link></div>
    </header>
    {error && <div role="alert" className="mx-auto mb-4 max-w-7xl rounded-xl border border-red-300 bg-red-50 p-4 text-red-700">{error}</div>}
    <section className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3">
      {lanes.map(lane => { const cards = orders.filter(o => o.status === lane.status); return <div key={lane.status} className="min-h-[320px] rounded-[1.6rem] border border-[#e9dfd2] bg-white/80 p-4 shadow-sm"><h2 className="mb-5 flex items-center justify-between font-semibold"><span className="flex items-center gap-2"><lane.icon className="h-5 w-5 text-[#98734f]"/>{lane.title}</span><span className="rounded-full bg-[#f1e7d9] px-3 py-1 text-xs">{cards.length}</span></h2>
        {cards.length === 0 && <p className="rounded-xl border border-dashed border-[#e2d7ca] p-7 text-center text-sm text-[#8c7c6c]">Aucune commande dans cette étape</p>}
        <div className="space-y-3">{cards.map(order => <article key={order.id} className="rounded-2xl border border-[#e9dfd2] bg-white p-4 shadow-sm"><div className="flex justify-between gap-2"><strong>{order.reference}</strong><span className="rounded-full bg-[#f4ebe0] px-2 py-1 text-xs">Table {order.tableId}</span></div><p className="mt-1 text-xs text-[#998575]">{new Date(order.createdAt).toLocaleString("fr-FR")}</p><ul className="my-4 space-y-1 border-y border-[#eee4d9] py-3 text-sm">{order.items.map((item, index) => <li key={`${item.productId}-${index}`} className="flex justify-between"><span>{item.productName}</span><b>× {item.quantity}</b></li>)}</ul><Button className="w-full" disabled={busy !== null} onClick={() => void advance(order.id, lane.next)}>{busy === order.id ? "Enregistrement…" : lane.action}</Button></article>)}</div>
      </div>; })}
    </section>
    <div className="mx-auto mt-5 max-w-7xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
      <h2 className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Prêtes pour le service · {orders.filter(o => o.status === 'prete').length}</h2>
      
    </div>

  </main>;
}

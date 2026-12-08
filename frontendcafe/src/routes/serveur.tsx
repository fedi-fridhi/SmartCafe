import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Coffee, RefreshCw, Armchair, Wallet, Sparkles, UtensilsCrossed, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoleGuard, StatusPill } from "@/components/shared/RoleGuard";
import { ReceiptButton } from "@/components/shared/ReceiptButton";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type OrderRecord } from "@/services/api";
import { useStore, formatPrice } from "@/lib/store";
import { orderStatusLabels, tableStatusLabels } from "@/data/mock";

export const Route = createFileRoute("/serveur")({
  head: () => ({ meta: [{ title: "Service en salle — SmartCafé" }] }),
  component: () => <RoleGuard role="serveur"><ServiceDashboard /></RoleGuard>,
});

const finished = (o: OrderRecord) => o.status === "annulee" || ((o.status === "servie" || o.status === "payee") && (o.paymentStatus === "paye" || o.paymentStatus === "rembourse"));
const badgeColor: Record<string, string> = {
  en_attente: "bg-stone-100 text-stone-700", en_preparation: "bg-amber-100 text-amber-900",
  prete: "bg-emerald-100 text-emerald-900", servie: "bg-blue-100 text-blue-900",
};

function ServiceDashboard() {
  const { tables, setTables } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pendingTpe, setPendingTpe] = useState<Awaited<ReturnType<typeof api.getPendingTpePayments>>>([]);
  const [tpeRefs, setTpeRefs] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [paymentBusy, setPaymentBusy] = useState<number | null>(null);
  const [history, setHistory] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState<OrderRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [requestKey,setRequestKey] = useState('');
  const [tip,setTip] = useState('0');
  const [method,setMethod] = useState<'especes'|'carte_sur_place'>('especes');
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('').replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
  const [paymentConfirm, setPaymentConfirm] = useState(false);
  const [view, setView] = useState<"commandes" | "tables">("commandes");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, pending] = await Promise.all([api.getOrders(), api.getPendingTpePayments().catch(() => [])]);
      setOrders(list);
      setPendingTpe(pending);
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Chargement des commandes impossible"); }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  useLiveUpdates(refresh);

  async function serve(order: OrderRecord) {
    if (busy !== null || order.status !== "prete") return;
    setBusy(order.id);
    try { await api.updateOrderStatus(order.id, "servie"); toast.success("Commande servie"); await refresh(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Transition impossible"); await refresh(); }
    finally { setBusy(null); }
  }

  function openPayment(order: OrderRecord) {
    const remaining = Math.max(0, Math.round((Number(order.total) - Number(order.paidAmount ?? 0)) * 100) / 100);
    setTip('0'); setMethod('especes'); setRequestKey(newKey());
    setPaymentOrder(order);
    setPaymentAmount(remaining.toFixed(2));
    setPaymentConfirm(false);
  }

  async function payment() {
    const order = paymentOrder;
    if (!order || paymentBusy !== null) return;
    const remaining = Math.max(0, Math.round((Number(order.total) - Number(order.paidAmount ?? 0)) * 100) / 100);
    const amount = Number(paymentAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(Math.round(amount * 100) - amount * 100) > 0.001) {
      toast.error('Saisissez le montant réellement reçu, en dinars.'); return;
    }
    const gratuity = Number(tip);
    if (!Number.isFinite(gratuity) || gratuity < 0 || gratuity > 999999 || Math.abs(gratuity*100-Math.round(gratuity*100))>.001 || (method==='carte_sur_place' && amount>remaining)) {toast.error('Vérifiez les montants.');return;}
    if (!paymentConfirm) { setPaymentConfirm(true); return; }
    // Le montant versé en surplus est rendu au client et n'est pas comptabilisé en recette.
    const applied = Math.min(amount, remaining);
    setPaymentBusy(order.id);
    try {
      await api.recordOrderPayment(order.id, method, applied, requestKey, gratuity);
      toast.success("Paiement enregistré");
      setPaymentOrder(null);
      await refresh();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Encaissement impossible"); await refresh(); }
    finally { setPaymentBusy(null); }
  }

  async function changeTable(id: number, operation: "arrival" | "departure" | "startCleaning" | "finishCleaning") {
    try {
      const updated = operation === "departure" ? await api.checkoutTable(id) : operation === "arrival" ? await api.updateTableOperationalStatus(id, "occupee") : await api.updateTableCleanliness(id, operation === "startCleaning" ? "nettoyage_en_cours" : "propre");
      setTables(all => all.map(table => table.id === String(id) ? { ...table, status: updated.status, cleanliness: updated.cleanliness } : table));
      toast.success("Table mise à jour");
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Mise à jour de la table impossible"); }
  }

  const activeOrders = useMemo(() => orders.filter(o => !finished(o)), [orders]);
  const displayed = history ? orders.filter(finished) : activeOrders;
  const waiting = activeOrders.filter(o => o.status === "en_attente").length;
  const ready = activeOrders.filter(o => o.status === "prete").length;
  const unpaid = activeOrders.filter(o => ["non_paye", "partiel"].includes(o.paymentStatus)).length;

  return <main className="min-h-screen bg-[#f8f4ed] pb-16 text-[#342519]">
    <div className="mx-auto max-w-7xl px-4 pt-8 md:px-8">
      <header className="relative mb-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#261911] to-[#60412c] p-7 text-white shadow-xl md:p-9">
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em] text-[#e7b889]"><UtensilsCrossed className="h-4 w-4" /> SMARTCAFÉ · SERVICE EN SALLE</p><h1 className="font-serif text-4xl font-semibold md:text-5xl">Le service, en un coup d'œil.</h1></div>
          <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void refresh()}><RefreshCw className="mr-2 h-4 w-4" /> Actualiser</Button><Link to="/barista" className="inline-flex items-center rounded-xl border border-white/30 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"><Coffee className="mr-2 h-4 w-4"/>Barista</Link></div>
        </div>

      </header>

      <section aria-label="Indicateurs du service" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "À préparer", value: waiting, icon: Clock3, color: "text-amber-700" },
          { label: "Prêtes à servir", value: ready, icon: CheckCircle2, color: "text-emerald-700" },
          { label: "Paiements à régler", value: unpaid, icon: Wallet, color: "text-rose-700" },
          { label: "Tables occupées", value: tables.filter(t => t.status === "occupee").length, icon: Armchair, color: "text-blue-700" },
        ].map((item) => <article key={item.label} className="rounded-[1.4rem] border border-[#e9dfd2] bg-white p-5 shadow-sm"><div className="flex items-center gap-2 text-xs font-medium text-[#806d5c]"><item.icon className={`h-5 w-5 ${item.color}`}/>{item.label}</div><p className="mt-2 text-3xl font-bold tabular-nums">{item.value}</p></article>)}
      </section>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#ede4d9] p-1"><button type="button" onClick={() => setView("commandes")} className={`rounded-lg px-5 py-2 text-sm font-semibold ${view === "commandes" ? "bg-white shadow" : "text-[#806d5c]"}`}>Commandes</button><button type="button" onClick={() => setView("tables")} className={`rounded-lg px-5 py-2 text-sm font-semibold ${view === "tables" ? "bg-white shadow" : "text-[#806d5c]"}`}>Tables</button></div>
        {view === "commandes" && <Button variant="outline" onClick={() => setHistory(value => !value)}>{history ? "Voir le service actif" : "Historique des commandes"}</Button>}
      </div>

      {error && <div role="alert" className="mb-5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">{error}</div>}
      {pendingTpe.length > 0 && <section aria-label="Paiements en attente de confirmation" className="mb-6 space-y-3 rounded-[1.5rem] border border-amber-300 bg-amber-50/70 p-5">
        <h2 className="font-serif text-xl font-semibold text-amber-950">Paiements TPE / Espèces à confirmer ({pendingTpe.length})</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {pendingTpe.map((p) => <article key={p.id} className="rounded-xl border bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-sm">
              <strong>{p.orderReference} · Table {p.tableNumber}</strong>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{p.method === 'CARD_TPE' ? 'Carte TPE' : 'Espèces'}</span>
            </div>
            <p className="mt-1 text-sm">Commande : {formatPrice(Number(p.initialAmount))} · Pourboire : {formatPrice(Number(p.tipAmount))} · <strong>Total : {formatPrice(Number(p.totalAmount))}</strong></p>
            {p.method === 'CARD_TPE' && <input type="text" placeholder="Réf. ticket TPE (optionnel)" value={tpeRefs[p.id] ?? ''} onChange={(e) => setTpeRefs(prev => ({ ...prev, [p.id]: e.target.value }))} className="mt-2 w-full rounded-lg border px-3 py-1.5 text-sm" />}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled={paymentBusy !== null} onClick={async () => {
                setPaymentBusy(p.orderId);
                try { await api.confirmTpePayment(p.id, tpeRefs[p.id]); toast.success('Paiement confirmé'); await refresh(); }
                catch (e) { toast.error(e instanceof Error ? e.message : 'Confirmation impossible'); await refresh(); }
                finally { setPaymentBusy(null); }
              }}>Confirmer le paiement</Button>
              <Button size="sm" variant="outline" disabled={paymentBusy !== null} onClick={async () => {
                setPaymentBusy(p.orderId);
                try { await api.failTpePayment(p.id, 'FAILED'); toast.message('Paiement marqué refusé'); await refresh(); }
                catch (e) { toast.error(e instanceof Error ? e.message : 'Action impossible'); }
                finally { setPaymentBusy(null); }
              }}>Paiement refusé</Button>
            </div>
          </article>)}
        </div>
      </section>}
      {view === "commandes" && <section aria-label={history ? "Historique des commandes" : "Commandes du service"} className="space-y-4">
        {displayed.length === 0 && <div className="rounded-[1.6rem] border border-dashed border-[#dac9b7] bg-white p-10 text-center"><Sparkles className="mx-auto mb-3 h-9 w-9 text-[#b38a65]"/><p className="font-serif text-2xl">{history ? "Aucune commande terminée" : "Le service est à jour"}</p></div>}
        <div className="grid gap-4 lg:grid-cols-2">{displayed.map(order => <article key={order.id} className="rounded-[1.5rem] border border-[#e9dfd2] bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-[#a27b59]">Commande {order.reference}</p><h2 className="mt-1 font-serif text-2xl">Table {order.tableId}</h2>{order.guestName && <p className="text-sm font-medium text-[#715643]">{order.guestName}</p>}<p className="mt-1 text-xs text-[#8e806f]">{new Date(order.createdAt).toLocaleString("fr-FR")}</p></div><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${badgeColor[order.status] ?? "bg-stone-100 text-stone-700"}`}>{orderStatusLabels[order.status]}</span></div>
          <div className="my-4 space-y-2 border-y border-[#f0e7dd] py-4">{order.items.map((line, i) => <div key={`${line.productId}-${i}`} className="flex justify-between gap-3 text-sm"><span>{line.productName}</span><strong>× {line.quantity}</strong></div>)}</div>
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xl font-semibold tabular-nums">{formatPrice(Number(order.total))}</p><p className="text-xs text-[#826e5d]">{order.paymentStatus === "paye" ? "Payée" : order.paymentStatus === "partiel" ? "Partiellement payée" : order.paymentStatus === "rembourse" ? "Remboursée" : "Non payée"}</p></div><div className="flex flex-wrap gap-2"><ReceiptButton orderId={order.id}/>{!history && order.status === "prete" && <Button disabled={busy !== null} onClick={() => void serve(order)}><ClipboardCheck className="mr-2 h-4 w-4"/> {busy === order.id ? "Enregistrement…" : "Marquer servie"}</Button>}{!history && order.status !== "annulee" && ["non_paye","partiel"].includes(order.paymentStatus) && <Button variant="outline" disabled={paymentBusy !== null} onClick={() => openPayment(order)}>{paymentBusy === order.id ? "Encaissement…" : "Encaisser"}</Button>}</div></div>
        </article>)}</div>
      </section>}
      {view === "tables" && <section aria-label="Plan des tables" className="space-y-5">{["Terrasse", "Salle", "Salon"].map(zone => <div key={zone}><h2 className="mb-3 font-serif text-2xl">{zone}</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{tables.filter(t => t.zone.toLowerCase() === zone.toLowerCase()).map(t => <article key={t.id} className="rounded-2xl border border-[#e8ddcf] bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><strong className="font-serif text-2xl">T{t.number}</strong><Armchair className="h-5 w-5 text-[#a67e55]"/></div><p className="mb-3 text-xs text-[#817062]">{t.seats} places · {t.zone}</p><StatusPill status={t.status} label={tableStatusLabels[t.status]}/><p className="mt-2 text-xs text-[#817062]">{t.cleanliness === "a_nettoyer" ? "À nettoyer" : t.cleanliness === "nettoyage_en_cours" ? "Nettoyage en cours" : "Propre"}</p><div className="mt-3 grid gap-2">{t.status === "libre" && t.cleanliness === "propre" && <Button size="sm" variant="outline" onClick={() => void changeTable(Number(t.id), "arrival")}>Installer</Button>}{t.status === "occupee" && <Button size="sm" variant="outline" onClick={() => void changeTable(Number(t.id), "departure")}>Départ · À nettoyer</Button>}{t.cleanliness === "a_nettoyer" && <Button size="sm" variant="outline" onClick={() => void changeTable(Number(t.id), "startCleaning")}>Commencer nettoyage</Button>}{t.cleanliness === "nettoyage_en_cours" && <Button size="sm" variant="outline" onClick={() => void changeTable(Number(t.id), "finishCleaning")}>Terminer nettoyage</Button>}</div></article>)}</div></div>)}</section>}
      <Dialog open={!!paymentOrder} onOpenChange={(open) => { if (!open && paymentBusy === null) setPaymentOrder(null); }}>
        <DialogContent className="max-w-md rounded-[2rem] border-[#e5d1bd] bg-[#fffaf5] p-7">
          <DialogHeader>
            <DialogTitle className="font-serif text-3xl">Encaisser la commande</DialogTitle>
            <DialogDescription>Vérifiez que le client a réellement remis le montant avant de confirmer.</DialogDescription>
          </DialogHeader>
          {paymentOrder && <div className="space-y-4">
            <div className="rounded-2xl bg-[#f2e7dc] p-4">
              <p className="text-sm text-[#7c604e]">{paymentOrder.reference}</p>
              <p className="mt-2 text-sm">Total : {formatPrice(paymentOrder.total)}</p>
              <p className="text-sm">Déjà encaissé : {formatPrice(Number(paymentOrder.paidAmount ?? 0))}</p>
              <p className="mt-2 text-2xl font-semibold">Reste : {formatPrice(Math.max(0, paymentOrder.total - Number(paymentOrder.paidAmount ?? 0)))}</p>
            </div>
            <label className="block text-sm font-semibold">Montant reçu hors pourboire (DT)
              <input inputMode="decimal" type="number" min="0.01" step="0.01" value={paymentAmount} onChange={e => { setPaymentAmount(e.target.value); setPaymentConfirm(false); }} className="mt-2 w-full rounded-xl border bg-white px-4 py-3 text-lg" />
            </label>
            <label>Mode de paiement <select value={method} onChange={e=>{setMethod(e.target.value as typeof method);setPaymentConfirm(false);}}><option value="especes">Espèces</option><option value="carte_sur_place">Carte · transaction déjà acceptée au terminal</option></select></label>
            <label className="block">Pourboire choisi par le client (DT)<input type="number" min="0" step=".01" value={tip} onChange={e=>{setTip(e.target.value);setPaymentConfirm(false);}}/></label>
            <div className="flex gap-2">{[0,5,10,15].map(p=><Button key={p} size="sm" variant="outline" onClick={()=>{setTip((Math.min(Number(paymentAmount),paymentOrder.total)*p/100).toFixed(2));setPaymentConfirm(false);}}>{p}%</Button>)}</div>
            {(() => {
              const remaining = Math.max(0, Math.round((paymentOrder.total - Number(paymentOrder.paidAmount ?? 0)) * 100) / 100);
              const cash = Number(paymentAmount.replace(',', '.'));
              const valid = Number.isFinite(cash) && cash > 0 && Math.abs(Math.round(cash * 100) - cash * 100) < .001;
              return <div className="space-y-2 rounded-2xl border bg-white p-4 text-sm" aria-live="polite">
                <div className="flex justify-between"><span>Montant comptabilisé</span><strong>{formatPrice(valid ? Math.min(cash, remaining) : 0)}</strong></div>
                <div className="flex justify-between"><span>Encore à payer après encaissement</span><strong>{formatPrice(valid ? Math.max(0, remaining-cash) : remaining)}</strong></div>
                <div className="flex justify-between text-emerald-800"><span>Monnaie à rendre au client</span><strong>{formatPrice(valid ? Math.max(0, cash-remaining) : 0)}</strong></div>
                {paymentConfirm && <p className="rounded-lg bg-amber-50 p-3 font-medium text-amber-900">Total encaissé avec pourboire : {formatPrice(Math.min(cash,remaining)+Number(tip))}. Confirmez la réception de ce montant.</p>}
              </div>;
            })()}
            <div className="flex flex-col gap-2 sm:flex-row">
              {paymentConfirm && <Button variant="outline" className="w-full py-6" disabled={paymentBusy !== null} onClick={() => setPaymentConfirm(false)}>Modifier</Button>}
              <Button className="w-full rounded-xl py-6 text-base" disabled={paymentBusy !== null || !(Number(paymentAmount.replace(',', '.')) > 0)} onClick={() => void payment()}>{paymentBusy !== null ? 'Enregistrement…' : paymentConfirm ? 'Valider le paiement reçu' : 'Vérifier le paiement'}</Button>
            </div>
          </div>}
        </DialogContent>
      </Dialog>
    </div>
  </main>;
}

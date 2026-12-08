import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Minus, Plus, ShoppingBag, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductCard } from "@/components/menu/ProductCard";
import { formatPrice, orderTotal, useStore } from "@/lib/store";
import { api, type DrinkOption } from "@/services/api";
import { categoryLabels, type Category } from "@/data/mock";

export const Route = createFileRoute("/menu")({
  head: () => ({
    meta: [
      { title: "Menu — SmartCafé" },
      { name: "description", content: "Cafés, boissons et pâtisseries SmartCafé." },
      { property: "og:title", content: "Menu — SmartCafé" },
      { property: "og:description", content: "Cafés, boissons et pâtisseries." },
    ],
  }),
  component: MenuPage,
});

function MenuPage() {
  const { products, productsLoading, productsError, cart, addToCart, removeFromCart, clearCart, setOrders, tables, user, reloadProducts } = useStore();
  const [selectedTable, setSelectedTable] = useState("");
  const [options, setOptions] = useState<Record<string, DrinkOption>>({});
  const surcharges: Record<DrinkOption, number> = { standard: 0, lait_avoine: 0.8, caramel: 0.7, chocolat: 0.9 };
  const [cat, setCat] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const list = products.filter((p) => p.available && (cat === "all" || p.category === cat) && `${p.name} ${p.description}`.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr')));
  const total = orderTotal(cart, products) + cart.reduce((sum, item) => sum + item.qty * surcharges[options[item.productId] ?? "standard"], 0);
  const [lastOrder, setLastOrder] = useState<string | null>(null);
  const [guestTracking, setGuestTracking] = useState<{ reference: string; trackingToken: string; guestName: string } | null>(null);
  const [guestName, setGuestName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function checkout() {
    if (!selectedTable) return;
    if (submitting) return;
    if (!user && guestName.trim().length < 2) { toast.error('Indiquez votre nom pour suivre votre commande.'); return; }
    if (user && user.role !== "client") { toast.error("Pour commander, utilisez un compte client ou déconnectez-vous."); return; }
    setSubmitting(true);
    try {
      const created = user?.role === "client" ? await api.createOrder({ tableId: Number(selectedTable), items: cart.map((item) => ({ productId: item.productId, quantity: item.qty, option: options[item.productId] ?? "standard" })) }) : await api.createGuestOrder({ guestName: guestName.trim(), tableId: Number(selectedTable), items: cart.map(item => ({ productId: item.productId, quantity: item.qty, option: options[item.productId] ?? "standard" })) });
      if ("trackingToken" in created && typeof created.trackingToken === "string") {
        const tracking = { reference: created.reference, trackingToken: created.trackingToken, guestName: guestName.trim() };
        setGuestTracking(tracking);
        try { sessionStorage.setItem("smartcafe_guest_order", JSON.stringify(tracking)); } catch { /* Offer manual copy below. */ }
      } else { setGuestTracking(null); }
      setOrders((all) => [{ id: String(created.id), tableId: String(created.tableId), clientName: `Table ${created.tableId}`, items: created.items.map((item) => ({ productId: item.productId, qty: item.quantity })), status: created.status, createdAt: new Date(created.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) }, ...all]);
      clearCart(); setOptions({}); setGuestName(''); reloadProducts(); setSelectedTable(""); setLastOrder(created.reference); toast.success(`Commande ${created.reference} enregistrée.`);
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Commande impossible."); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <section className="relative mb-8 overflow-hidden rounded-[2rem] bg-gradient-to-r from-[#211711] via-[#4d3022] to-[#84634a] p-7 text-white shadow-xl sm:p-11">
        <div className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-[#d5a478]/15 blur-2xl" aria-hidden="true"/>
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wider"><Sparkles className="h-3.5 w-3.5"/> CARTE SMARTCAFÉ</span>
          <h1 className="mt-5 font-serif text-5xl font-semibold sm:text-6xl">À chaque envie, son café.</h1>
          <p className="mt-3 max-w-lg text-sm leading-7 text-[#eeddd0] sm:text-base">Cafés de spécialité, boissons fraîches et pâtisseries. Commandez à votre table, avec ou sans compte.</p>
        </div>
      </section>
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="font-serif text-3xl font-semibold">Notre sélection</h2><span className="rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground">{list.length} spécialités</span></div>
      <label className="mb-5 flex max-w-md items-center gap-2 rounded-2xl border bg-card px-4 py-2.5 shadow-sm"><Search className="h-4 w-4 text-muted-foreground"/><span className="sr-only">Rechercher un produit</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un café, une boisson, une douceur…" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" /></label>
      <div className="mb-6 flex flex-wrap gap-2">
        {(["all", "cafes", "boissons", "patisseries"] as const).map((c) => (
          <Button key={c} variant={cat === c ? "default" : "outline"} size="sm" className="rounded-full" onClick={() => setCat(c)}>
            {c === "all" ? "Tout" : categoryLabels[c]}
          </Button>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {productsLoading && <p className="text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">Nous préparons la carte…</p>}
          {productsError && <p className="text-sm text-destructive sm:col-span-2 xl:col-span-3">Le menu est momentanément indisponible. Veuillez actualiser la page dans quelques instants.</p>}
          {!productsLoading && !productsError && list.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-6 text-sm text-muted-foreground">Aucun produit trouvé. Essayez une autre recherche.</p>}
          {!productsLoading && !productsError && list.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        <aside className="h-fit rounded-[1.75rem] border border-primary/10 bg-card p-6 shadow-lg lg:sticky lg:top-24">
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><ShoppingBag className="h-5 w-5 text-accent" /> Panier</h2>
          {cart.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Votre panier est vide.</p> : (
            <ul className="mt-4 space-y-3">
              {cart.map((l) => {
                const p = products.find((x) => x.id === l.productId)!;
                return (
                  <li key={l.productId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-b pb-3 text-sm">
                    <span className="flex-1">{p.name}</span>
                    <div className="flex items-center gap-2">
                      <button aria-label="Retirer" onClick={() => removeFromCart(p.id)} className="rounded-full border p-1"><Minus className="h-3 w-3" /></button>
                      <span className="w-4 text-center">{l.qty}</span>
                      <button aria-label="Ajouter" onClick={() => addToCart(p.id)} className="rounded-full border p-1"><Plus className="h-3 w-3" /></button>
                    </div>
                    {p.category !== 'patisseries' && <label className="mt-2 block w-full text-xs text-muted-foreground">Personnalisation<select aria-label={`Option pour ${p.name}`} className="mt-1 w-full rounded-lg border bg-background px-2 py-2 text-xs" value={options[p.id] ?? 'standard'} onChange={e => setOptions(current => ({ ...current, [p.id]: e.target.value as DrinkOption }))}><option value="standard">Standard · +0 DT</option><option value="lait_avoine">Lait d’avoine · +0,80 DT</option><option value="caramel">Caramel · +0,70 DT</option><option value="chocolat">Chocolat · +0,90 DT</option></select></label>}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-5 flex justify-between border-t pt-4 font-semibold"><span>Total</span><span>{formatPrice(total)}</span></div>
          {!user && <label className="mt-4 block text-sm font-medium">Votre nom complet<Input className="mt-1" placeholder="Ex. Amine" value={guestName} maxLength={100} onChange={e => setGuestName(e.target.value)} required /></label>}
          <label className="mt-4 block text-sm font-medium">Votre table<select className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={selectedTable} onChange={(event) => setSelectedTable(event.target.value)}><option value="">Sélectionner votre table</option>{[...new Set(tables.map(table => table.zone))].map((zone) => <optgroup key={zone} label={zone}>{tables.filter((table) => table.zone === zone && table.status !== "indisponible" && table.status !== "en_nettoyage" && (!table.cleanliness || table.cleanliness === "propre")).map((table) => <option key={table.id} value={table.id}>Table T{table.number}</option>)}</optgroup>)}</select></label>
          <Button className="mt-4 w-full" disabled={!cart.length || !selectedTable || (!user && guestName.trim().length < 2) || submitting || (!!user && user.role !== "client")} onClick={() => void checkout()}>{submitting ? "Enregistrement…" : "Commander"}</Button>
          {!user && <p className="mt-3 text-xs text-muted-foreground">Commande sans compte disponible. Conservez votre code de suivi ; les points fidélité sont réservés aux clients connectés.</p>}
          {lastOrder && <div role="status" className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"><p className="font-semibold">Commande {lastOrder} confirmée</p>{guestTracking ? <><p className="mt-2 text-xs">Code privé court : <strong className="rounded bg-white px-2 py-1 font-mono text-base tracking-widest text-primary">{guestTracking.trackingToken}</strong></p><Button size="sm" variant="outline" className="mt-2" onClick={() => navigator.clipboard.writeText(`Nom : ${guestTracking.guestName}\nRéférence : ${guestTracking.reference}\nCode : ${guestTracking.trackingToken}`)}>Copier mon code</Button><Link to="/suivi" className="mt-2 flex items-center gap-1 font-semibold text-primary underline">Suivre sans compte <ArrowUpRight className="h-4 w-4"/></Link></> : <Link to="/client" className="mt-1 inline-block font-semibold text-primary underline">Suivre ma commande →</Link>}</div>}
          <p className="mt-2 text-xs text-muted-foreground">Les prix sont vérifiés à la commande. Gardez votre code personnel pour retrouver votre suivi.</p>
        </aside>
      </div>
    </div>
  );
}

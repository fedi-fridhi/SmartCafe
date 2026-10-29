import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/menu/ProductCard";
import { PageTitle } from "@/components/shared/RoleGuard";
import { formatPrice, orderTotal, useStore } from "@/lib/store";
import { api } from "@/services/api";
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
  const { products, productsLoading, productsError, cart, addToCart, removeFromCart, clearCart, setOrders, tables } = useStore();
  const [selectedTable, setSelectedTable] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const list = products.filter((p) => cat === "all" || p.category === cat);
  const total = orderTotal(cart, products);

  async function checkout() {
    if (!selectedTable) return;
    try {
      const created = await api.createOrder({ tableId: Number(selectedTable), items: cart.map((item) => ({ productId: item.productId, quantity: item.qty })) });
      setOrders((all) => [{ id: String(created.id), tableId: String(created.tableId), clientName: `Table ${created.tableId}`, items: created.items.map((item) => ({ productId: item.productId, qty: item.quantity })), status: created.status, createdAt: new Date(created.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) }, ...all]);
      clearCart(); setSelectedTable(""); toast.success(`Commande enregistrée pour la table T${created.tableId}.`);
    } catch { toast.error("Impossible d'enregistrer la commande pour cette table."); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageTitle title="Notre menu" subtitle="Filtrez par catégorie et composez votre panier." />
      <div className="mb-6 flex flex-wrap gap-2">
        {(["all", "cafes", "boissons", "patisseries"] as const).map((c) => (
          <Button key={c} variant={cat === c ? "default" : "outline"} size="sm" className="rounded-full" onClick={() => setCat(c)}>
            {c === "all" ? "Tout" : categoryLabels[c]}
          </Button>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {productsLoading && <p className="text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">Chargement des produits depuis l'API…</p>}
          {productsError && <p className="text-sm text-destructive sm:col-span-2 xl:col-span-3">Le menu n'a pas pu être chargé ({productsError}). Démarrez le backend NestJS sur le port 3000, puis réessayez.</p>}
          {!productsLoading && !productsError && list.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        <aside className="h-fit rounded-2xl bg-card p-5 shadow-soft lg:sticky lg:top-24">
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><ShoppingBag className="h-5 w-5 text-accent" /> Panier</h2>
          {cart.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Votre panier est vide.</p> : (
            <ul className="mt-4 space-y-3">
              {cart.map((l) => {
                const p = products.find((x) => x.id === l.productId)!;
                return (
                  <li key={l.productId} className="flex items-center justify-between text-sm">
                    <span className="flex-1">{p.name}</span>
                    <div className="flex items-center gap-2">
                      <button aria-label="Retirer" onClick={() => removeFromCart(p.id)} className="rounded-full border p-1"><Minus className="h-3 w-3" /></button>
                      <span className="w-4 text-center">{l.qty}</span>
                      <button aria-label="Ajouter" onClick={() => addToCart(p.id)} className="rounded-full border p-1"><Plus className="h-3 w-3" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-5 flex justify-between border-t pt-4 font-semibold"><span>Total</span><span>{formatPrice(total)}</span></div>
          <label className="mt-4 block text-sm font-medium">Votre table<select className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={selectedTable} onChange={(event) => setSelectedTable(event.target.value)}><option value="">Choisir Salle ou Terrasse</option>{(["salle", "terrasse"] as const).map((zone) => <optgroup key={zone} label={zone === "salle" ? "Salle" : "Terrasse"}>{tables.filter((table) => table.zone.toLowerCase() === zone && table.status !== "indisponible" && table.status !== "en_nettoyage").map((table) => <option key={table.id} value={table.id}>Table T{table.number}</option>)}</optgroup>)}</select></label>
          <Button className="mt-4 w-full" disabled={!cart.length || !selectedTable} onClick={() => void checkout()}>Valider la commande</Button>
          <p className="mt-2 text-xs text-muted-foreground">La commande est enregistrée avec le numéro de table choisi.</p>
        </aside>
      </div>
    </div>
  );
}

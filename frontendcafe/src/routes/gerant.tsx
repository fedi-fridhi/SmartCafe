import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle, RoleGuard } from "@/components/shared/RoleGuard";
import { formatPrice, useStore } from "@/lib/store";
import { api, type ServerAccount } from "@/services/api";
import { categoryLabels, type Category, type Product } from "@/data/mock";

export const Route = createFileRoute("/gerant")({
  head: () => ({
    meta: [
      { title: "Espace gérant — SmartCafé" },
      { name: "description", content: "Gestion des produits, tables, serveurs et fidélité SmartCafé." },
      { property: "og:title", content: "Espace gérant — SmartCafé" },
      { property: "og:description", content: "Produits, tables, serveurs et fidélité." },
    ],
  }),
  component: () => <RoleGuard role="gerant"><ManagerSpace /></RoleGuard>,
});

const card = "rounded-2xl bg-card p-4 shadow-soft";

function ManagerSpace() {
  const s = useStore();
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pDescription, setPDescription] = useState("");
  const [pCategory, setPCategory] = useState<Category>("cafes");
  const [pImage, setPImage] = useState("hero.jpg");
  const [productDrafts, setProductDrafts] = useState<Record<string, Partial<Product>>>({});
  const [srv, setSrv] = useState("");
  const [serverEmail, setServerEmail] = useState("");
  const [serverPassword, setServerPassword] = useState("");
  const [serverAccounts, setServerAccounts] = useState<ServerAccount[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverDrafts, setServerDrafts] = useState<Record<number, { name: string; email: string; password: string }>>({});
  const [tableNumber, setTableNumber] = useState("");
  const [tableCapacity, setTableCapacity] = useState("2");
  const [tableZone, setTableZone] = useState("Salle");

  useEffect(() => {
    api.getServerAccounts().then(setServerAccounts).catch(() => setServerError("Impossible de charger les comptes Serveur."));
  }, []);

  async function createServer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    try {
      const account = await api.createServerAccount({ name: srv, email: serverEmail, password: serverPassword });
      setServerAccounts((accounts) => [...accounts, account]);
      setSrv("");
      setServerEmail("");
      setServerPassword("");
    } catch {
      setServerError("Création impossible : vérifiez les champs et l’unicité de l’e-mail.");
    }
  }

  async function toggleServer(account: ServerAccount) {
    setServerError(null);
    try {
      await api.setServerAccountActive(account.id, !account.active);
      setServerAccounts((accounts) => accounts.map((item) => item.id === account.id ? { ...item, active: !item.active } : item));
    } catch {
      setServerError("Modification du compte impossible.");
    }

    async function updateServer(account: ServerAccount) {
      const draft = serverDrafts[account.id];
      if (!draft) return;
      try {
        const updated = await api.updateServerAccount(account.id, {
          name: draft.name,
          email: draft.email,
          ...(draft.password ? { password: draft.password } : {}),
        });
        setServerAccounts((accounts) => accounts.map((item) => item.id === account.id ? updated : item));
        setServerDrafts((drafts) => ({ ...drafts, [account.id]: { ...draft, password: "" } }));
      } catch {
        setServerError("Modification du compte impossible.");
      }
    }
  }

  async function addTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const table = await api.createTable({ tableNumber: Number(tableNumber), capacity: Number(tableCapacity), zone: tableZone });
      s.setTables((tables) => [...tables, { id: String(table.id), number: table.tableNumber, seats: table.capacity, zone: table.zone, status: table.status }].sort((a, b) => a.number - b.number));
      setTableNumber("");
    } catch {
      setServerError("Impossible d’ajouter cette table.");
    }
  }

  async function changeCapacity(tableId: string, capacity: number) {
    try {
      const updated = await api.updateTable(Number(tableId), { capacity });
      s.setTables((tables) => tables.map((table) => table.id === tableId ? { ...table, seats: updated.capacity } : table));
    } catch {
      setServerError("Impossible de modifier la capacité de cette table.");
    }

  }

  async function updateTable(tableId: string, update: { tableNumber?: number; zone?: string }) {
    try {
      const updated = await api.updateTable(Number(tableId), update);
      s.setTables((tables) => tables.map((table) => table.id === tableId ? { ...table, number: updated.tableNumber, zone: updated.zone } : table));
    } catch {
      setServerError("Impossible de modifier cette table.");
    }
  }

  async function deactivateTable(tableId: string) {
    try {
      await api.deactivateTable(Number(tableId));
      s.setTables((tables) => tables.map((table) => table.id === tableId ? { ...table, status: "indisponible" } : table));
    } catch {
      setServerError("Cette table ne peut pas être désactivée avec des réservations futures confirmées.");
    }

  }

  async function saveProduct(product: Product) {
    const updated = await api.updateProduct(product.id, productDrafts[product.id] ?? product);
    s.setProducts((all) => all.map((item) => item.id === product.id ? updated : item));
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const product = await api.createProduct({ name: pName, description: pDescription, price: Number(pPrice), category: pCategory, image: pImage, available: true });
      s.setProducts((all) => [...all, product]);
      setPName(""); setPPrice(""); setPDescription(""); setPImage("hero.jpg");
    } catch {
      setServerError("Impossible d’ajouter le produit.");
    }
  }

  async function updateReservation(id: string, action: "confirm" | "refuse") {
    try {
      const updated = action === "confirm" ? await api.confirmReservation(Number(id)) : await api.refuseReservation(Number(id));
      s.setReservations((all) => all.map((item) => item.id === id ? { ...item, status: updated.status } : item));
    } catch {
      setServerError("Cette réservation ne peut plus être traitée.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageTitle title="Espace gérant" subtitle="Gestion du café." />
      <Tabs defaultValue="produits">
        <TabsList className="flex-wrap"><TabsTrigger value="produits">Produits</TabsTrigger><TabsTrigger value="tables">Tables</TabsTrigger><TabsTrigger value="serveurs">Serveurs</TabsTrigger><TabsTrigger value="reservations">Réservations</TabsTrigger></TabsList>

        <TabsContent value="produits" className="mt-4 space-y-3">
          {s.productsError && <p className="text-sm text-destructive">Catalogue API indisponible ({s.productsError}). Les ajouts ci-dessous restent locaux et ne sont pas enregistrés.</p>}
          <form className={`${card} grid gap-2 md:grid-cols-6`} onSubmit={addProduct}>
            <Input required placeholder="Nom du produit" value={pName} onChange={(e) => setPName(e.target.value)} className="flex-1 min-w-40" />
            <Input required placeholder="Description" value={pDescription} onChange={(e) => setPDescription(e.target.value)} />
            <Input required placeholder="Prix DT" type="number" step="0.01" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />
            <select className="rounded-md border bg-background px-3" value={pCategory} onChange={(e) => setPCategory(e.target.value as Category)}><option value="cafes">Cafés</option><option value="boissons">Boissons</option><option value="patisseries">Pâtisseries</option></select>
            <Input required placeholder="Image (fichier)" value={pImage} onChange={(e) => setPImage(e.target.value)} />
            <Button type="submit">Ajouter</Button>
          </form>
          {s.products.map((p) => (
            <form key={p.id} className={`${card} grid items-center gap-2 md:grid-cols-7`} onSubmit={(event) => { event.preventDefault(); void saveProduct(p); }}>
              <img src={p.image} alt="" loading="lazy" className="h-12 w-12 rounded-xl object-cover" />
              <Input value={productDrafts[p.id]?.name ?? p.name} onChange={(e) => setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], name: e.target.value } }))} />
              <Input value={productDrafts[p.id]?.description ?? p.description} onChange={(e) => setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], description: e.target.value } }))} />
              <Input type="number" step="0.01" value={productDrafts[p.id]?.price ?? p.price} onChange={(e) => setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], price: Number(e.target.value) } }))} />
              <select className="rounded-md border bg-background px-3" value={productDrafts[p.id]?.category ?? p.category} onChange={(e) => setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], category: e.target.value as Category } }))}><option value="cafes">Cafés</option><option value="boissons">Boissons</option><option value="patisseries">Pâtisseries</option></select>
              <Input value={productDrafts[p.id]?.image ?? p.image.split("/").pop() ?? ""} onChange={(e) => setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], image: e.target.value } }))} />
              <Switch checked={p.available} onCheckedChange={(v) => void api.updateProduct(p.id, { available: v }).then((updated) => s.setProducts((all) => all.map((x) => x.id === p.id ? updated : x)))} aria-label="Disponible" />
              <div className="flex gap-1"><Button size="sm" type="submit">Enregistrer</Button><Button size="icon" type="button" variant="ghost" aria-label="Désactiver" onClick={() => void api.deactivateProduct(p.id).then(() => s.setProducts((all) => all.map((x) => x.id === p.id ? { ...x, available: false } : x)))}><Trash2 className="h-4 w-4" /></Button></div>
            </form>
          ))}
        </TabsContent>

        <TabsContent value="tables" className="mt-4 space-y-3">
          <form className={`${card} grid gap-2 md:grid-cols-4`} onSubmit={addTable}>
            <Input required type="number" min={1} placeholder="Numéro" value={tableNumber} onChange={(event) => setTableNumber(event.target.value)} />
            <Input required type="number" min={1} placeholder="Capacité" value={tableCapacity} onChange={(event) => setTableCapacity(event.target.value)} />
            <select required className="rounded-md border bg-background px-3" value={tableZone} onChange={(event) => setTableZone(event.target.value)}><option value="salle">Salle</option><option value="terrasse">Terrasse</option></select>
            <Button type="submit">Ajouter la table</Button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {s.tables.map((t) => (
              <div key={t.id} className={`${card} flex items-center justify-between`}>
                <div><Input type="number" min={1} value={t.number} onChange={(event) => void updateTable(t.id, { tableNumber: Number(event.target.value) })} /><select className="mt-1 rounded-md border bg-background px-2 py-1 text-xs" value={t.zone.toLowerCase()} onChange={(event) => void updateTable(t.id, { zone: event.target.value })}><option value="salle">Salle</option><option value="terrasse">Terrasse</option></select></div>
                <div className="flex items-center gap-2 text-sm">
                  <Button size="sm" variant="outline" disabled={t.seats <= 1} onClick={() => void changeCapacity(t.id, t.seats - 1)}>−</Button>
                  {t.seats} pl.
                  <Button size="sm" variant="outline" onClick={() => void changeCapacity(t.id, t.seats + 1)}>+</Button>
                  <Button size="sm" variant="ghost" disabled={t.status === "indisponible"} onClick={() => void deactivateTable(t.id)}>Désactiver</Button>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="serveurs" className="mt-4 space-y-3">
          {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}
          <form className={`${card} grid gap-2 md:grid-cols-4`} onSubmit={createServer}>
            <Input required minLength={2} placeholder="Nom du serveur" value={srv} onChange={(e) => setSrv(e.target.value)} />
            <Input required type="email" placeholder="E-mail" value={serverEmail} onChange={(e) => setServerEmail(e.target.value)} />
            <Input required minLength={8} type="password" placeholder="Mot de passe" value={serverPassword} onChange={(e) => setServerPassword(e.target.value)} />
            <Button type="submit">Créer le compte</Button>
          </form>
          {serverAccounts.map((v) => (
            <div key={v.id} className={`${card} flex items-center justify-between`}>
              <div className="grid flex-1 gap-2 md:grid-cols-4">
                <Input value={serverDrafts[v.id]?.name ?? v.name} onChange={(e) => setServerDrafts((d) => ({ ...d, [v.id]: { name: e.target.value, email: d[v.id]?.email ?? v.email, password: d[v.id]?.password ?? "" } }))} />
                <Input type="email" value={serverDrafts[v.id]?.email ?? v.email} onChange={(e) => setServerDrafts((d) => ({ ...d, [v.id]: { name: d[v.id]?.name ?? v.name, email: e.target.value, password: d[v.id]?.password ?? "" } }))} />
                <Input type="password" placeholder="Nouveau mot de passe" value={serverDrafts[v.id]?.password ?? ""} onChange={(e) => setServerDrafts((d) => ({ ...d, [v.id]: { name: d[v.id]?.name ?? v.name, email: d[v.id]?.email ?? v.email, password: e.target.value } }))} />
                <Button type="button" onClick={() => void updateServer(v)}>Enregistrer</Button>
              </div>
              <div className="flex items-center gap-2 text-sm">{v.active ? "Actif" : "Inactif"}<Switch checked={v.active} onCheckedChange={() => void toggleServer(v)} /></div>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="reservations" className="mt-4 space-y-3">
          {s.reservations.filter((r) => r.status === "en_attente").map((r) => (
            <div key={r.id} className={`${card} flex items-center justify-between gap-3`}>
              <div><p className="font-semibold">{r.clientName}</p><p className="text-sm text-muted-foreground">{r.date} {r.time} · Table {r.tableId} · {r.people} pers.</p></div>
              <div className="flex gap-2"><Button onClick={() => void updateReservation(r.id, "confirm")}>Accepter</Button><Button variant="outline" onClick={() => void updateReservation(r.id, "refuse")}>Refuser</Button></div>
            </div>
          ))}
        </TabsContent>

      </Tabs>
    </div>
  );
}

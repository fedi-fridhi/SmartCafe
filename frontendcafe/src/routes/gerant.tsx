import { CreateRewardForm } from "@/components/shared/CreateRewardForm";
import { CoffeeFlavorManager } from "@/components/shared/CoffeeFlavorManager";
import { StaffFinance } from "@/components/shared/StaffFinance";
import { TablePresenceRequests } from "@/components/shared/TablePresenceRequests";
import { resourceAttributes, useNotificationFocus } from "@/lib/notification-navigation";
import { ManagerOrders } from "@/components/shared/ManagerOrders";
import { AdminUsers } from "@/components/shared/AdminUsers";
import { TablePerformance } from "@/components/shared/TablePerformance";
import { CustomerMessages } from "@/components/shared/CustomerMessages";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  Trash2,
  CalendarDays,
  Coffee,
  Armchair,
  Users,
  CheckCircle2,
  Clock3,
  UploadCloud,
  ImagePlus,
  Gift,
  Coins,
  RefreshCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle, RoleGuard } from "@/components/shared/RoleGuard";
import { formatPrice, useStore } from "@/lib/store";
import { FloorPlanEditor } from "@/components/shared/FloorPlanEditor";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type ServerAccount } from "@/services/api";
import { reservationStatusLabels, type Category, type Product } from "@/data/mock";

export const Route = createFileRoute("/gerant")({
  head: () => ({
    meta: [
      { title: "Espace gérant — SmartCafé" },
      {
        name: "description",
        content: "Gestion des produits, tables, serveurs et fidélité SmartCafé.",
      },
      { property: "og:title", content: "Espace gérant — SmartCafé" },
      { property: "og:description", content: "Produits, tables, serveurs et fidélité." },
    ],
  }),
  component: ManagementPage,
});

function ManagementPage() {
  const { role } = useStore();
  return role === "admin" ? (
    <RoleGuard role="admin">
      <AdminUsers />
    </RoleGuard>
  ) : (
    <RoleGuard role="gerant">
      <ManagerSpace />
    </RoleGuard>
  );
}

const card = "rounded-2xl bg-card p-4 shadow-soft";

function ManagerSpace() {
  const s = useStore();
  const { reloadReservations } = s;
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pCost, setPCost] = useState("");
  const [costs, setCosts] = useState<Record<string, number | "">>({});
  const [pDescription, setPDescription] = useState("");
  const [pCategory, setPCategory] = useState<Category>("cafes");
  const [pImage, setPImage] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [productImagesUploading, setProductImagesUploading] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState("overview");
  const [tabRestored, setTabRestored] = useState(false);
  useEffect(() => {
    const stored = window.sessionStorage.getItem("smartcafe.gerant.tab");
    if (
      stored &&
      [
        "overview",
        "produits",
        "tables",
        "serveurs",
        "reservations",
        "fidelite",
        "reclamations",
        "commandes",
        "paiements",
        "statistiques",
      ].includes(stored)
    )
      setActiveTab(stored);
    setTabRestored(true);
  }, []);
  useEffect(() => {
    if (tabRestored) window.sessionStorage.setItem("smartcafe.gerant.tab", activeTab);
  }, [activeTab, tabRestored]);
  const [revenueDate, setRevenueDate] = useState(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" }),
  );
  const [revenueShift, setRevenueShift] = useState<"jour" | "matin" | "nuit">("jour");
  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof api.getRevenue>> | null>(null);
  const [revenueBusy, setRevenueBusy] = useState(false);
  const [revenueError, setRevenueError] = useState<string | null>(null);
  const [calendarDay, setCalendarDay] = useState(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" }),
  );
  const [calendarView, setCalendarView] = useState(false);
  const target = useNotificationFocus("/gerant", (tab) => {
    setActiveTab(tab);
    if (tab === "reservations") setCalendarView(false);
  });
  const [rewards, setRewards] = useState<
    Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>
  >([]);
  const [pointsPerDt, setPointsPerDt] = useState("1");
  const [bonusEmail, setBonusEmail] = useState("");
  const [bonusPoints, setBonusPoints] = useState("10");
  const [verifiedClient, setVerifiedClient] = useState<{
    clientId: number;
    clientName: string;
    email: string;
    points: number;
  } | null>(null);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [loyaltyBusy, setLoyaltyBusy] = useState(false);
  const [rewardDrafts, setRewardDrafts] = useState<
    Record<number, { name: string; description: string; pointsCost: number }>
  >({});
  const [productDrafts, setProductDrafts] = useState<Record<string, Partial<Product>>>({});
  const [srv, setSrv] = useState("");
  const [serverEmail, setServerEmail] = useState("");
  const [serverPassword, setServerPassword] = useState("");
  const [staffRole, setStaffRole] = useState<ServerAccount["role"]>("serveur");
  const [serverAccounts, setServerAccounts] = useState<ServerAccount[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverDrafts, setServerDrafts] = useState<
    Record<number, { name: string; email: string; password: string }>
  >({});
  const [tableNumber, setTableNumber] = useState("");
  const [tableCapacity, setTableCapacity] = useState("2");
  const [tableZone, setTableZone] = useState("salle");
  const [reservationDrafts, setReservationDrafts] = useState<
    Record<string, { date: string; time: string; people: number; tableId: string }>
  >({});

  useEffect(() => {
    api
      .getServerAccounts()
      .then(setServerAccounts)
      .catch(() => setServerError("Impossible de charger les comptes du personnel."));
    api
      .managedProducts()
      .then((list) => setCosts(Object.fromEntries(list.map((p) => [p.id, p.costPrice ?? ""]))))
      .catch(() => {});
  }, []);
  useEffect(() => {
    void reloadReservations();
  }, [reloadReservations]);
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setRevenueBusy(true);
      try {
        const result = await api.getRevenue(revenueDate, revenueShift);
        if (mounted) {
          setRevenue(result);
          setRevenueError(null);
        }
      } catch {
        if (mounted) {
          setRevenue(null);
          setRevenueError("Impossible de charger la recette.");
        }
      } finally {
        if (mounted) setRevenueBusy(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [revenueDate, revenueShift]);
  async function reloadLoyalty() {
    try {
      const [list, settings] = await Promise.all([api.getRewards(), api.getLoyaltySettings()]);
      setRewards(list);
      setPointsPerDt(String(settings.pointsPerDt));
      setLoyaltyError(null);
    } catch (reason) {
      setLoyaltyError(
        reason instanceof Error ? reason.message : "Impossible de charger la fidélité",
      );
    }
  }
  useEffect(() => {
    void reloadLoyalty();
  }, []);
  useLiveUpdates(async () => {
    await Promise.all([
      s.reloadReservations(),
      reloadLoyalty(),
      api
        .getRevenue(revenueDate, revenueShift)
        .then(setRevenue)
        .catch(() => {}),
    ]);
  });
  // requestKey identifie l'opération pour empêcher un double crédit lors d'un nouvel envoi.
  // Fallback pour les navigateurs locaux sans crypto.randomUUID (p. ex. HTTP sur IP LAN).
  function newBonusRequestKey() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = Math.floor(Math.random() * 16);
      return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
  }
  async function grantPoints(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(bonusPoints);
    const email = bonusEmail.trim().toLowerCase();
    if (!email) {
      toast.error("Indiquez l’e-mail du client.");
      return;
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      toast.error("Saisissez entre 1 et 10 000 points.");
      return;
    }
    if (!window.confirm(`Ajouter ${amount} points au client ${email} ?`)) return;
    setLoyaltyBusy(true);
    try {
      const awarded = await api.awardLoyaltyPoints(email, amount, newBonusRequestKey());
      const verified = await api.lookupClientPoints(email);
      setVerifiedClient(verified);
      if (verified.points !== awarded.points) {
        toast.warning("Attribution envoyée, mais le solde diffère : veuillez vérifier dans MySQL.");
      } else {
        toast.success(`${awarded.clientName} : ${verified.points} points confirmés.`);
      }
      // Conserver l'e-mail affiché pour permettre de vérifier le même client.
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Impossible d’ajouter les points");
    } finally {
      setLoyaltyBusy(false);
    }
  }
  async function saveLoyaltySettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rate = Number(pointsPerDt);
    if (!Number.isFinite(rate) || rate <= 0) {
      toast.error("Taux de points invalide");
      return;
    }
    setLoyaltyBusy(true);
    try {
      await api.updateLoyaltySettings(rate);
      await reloadLoyalty();
      toast.success("Règle de fidélité enregistrée");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Modification impossible");
    } finally {
      setLoyaltyBusy(false);
    }
  }
  async function updateRewardDetails(id: number) {
    const draft = rewardDrafts[id];
    if (!draft) return;
    if (!draft.name.trim() || !Number.isInteger(draft.pointsCost) || draft.pointsCost < 1) {
      toast.error("Nom et coût en points valides requis");
      return;
    }
    setLoyaltyBusy(true);
    try {
      await api.updateReward(id, {
        name: draft.name.trim(),
        description: draft.description,
        pointsCost: draft.pointsCost,
      });
      await reloadLoyalty();
      setRewardDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast.success("Récompense modifiée");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Modification impossible");
    } finally {
      setLoyaltyBusy(false);
    }
  }
  async function removeReward(id: number) {
    if (
      !window.confirm(
        "Retirer cette récompense du catalogue ? Les échanges passés seront conservés.",
      )
    )
      return;
    setLoyaltyBusy(true);
    try {
      await api.deleteReward(id);
      await reloadLoyalty();
      toast.success("Récompense supprimée du catalogue");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Modification impossible");
    } finally {
      setLoyaltyBusy(false);
    }
  }
  async function createServer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    try {
      const account = await api.createServerAccount({
        name: srv,
        email: serverEmail,
        password: serverPassword,
        role: staffRole,
      });
      setServerAccounts((accounts) => [...accounts, account]);
      toast.success("Compte du personnel créé");
      setSrv("");
      setServerEmail("");
      setServerPassword("");
    } catch {
      setServerError("Création impossible : vérifiez les champs et l’unicité de l’e-mail.");
    }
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
      setServerAccounts((accounts) =>
        accounts.map((item) => (item.id === account.id ? updated : item)),
      );
      toast.success("Compte du personnel enregistré");
      setServerDrafts((drafts) => ({ ...drafts, [account.id]: { ...draft, password: "" } }));
    } catch {
      toast.error("Modification du compte impossible.");
    }
  }

  async function addTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const table = await api.createTable({
        tableNumber: Number(tableNumber),
        capacity: Number(tableCapacity),
        zone: tableZone,
      });
      s.setTables((tables) =>
        [
          ...tables,
          {
            id: String(table.id),
            number: table.tableNumber,
            seats: table.capacity,
            zone: table.zone,
            status: table.status,
          },
        ].sort((a, b) => a.number - b.number),
      );
      setTableNumber("");
      toast.success("Table ajoutée");
    } catch {
      toast.error("Impossible d’ajouter cette table (numéro déjà utilisé ou données invalides).");
    }
  }

  async function changeCapacity(tableId: string, capacity: number) {
    try {
      const updated = await api.updateTable(Number(tableId), { capacity });
      s.setTables((tables) =>
        tables.map((table) =>
          table.id === tableId ? { ...table, seats: updated.capacity } : table,
        ),
      );
      toast.success("Capacité mise à jour");
    } catch {
      toast.error("Impossible de modifier la capacité de cette table.");
    }
  }

  async function updateTable(
    tableId: string,
    update: {
      tableNumber?: number;
      zone?: string;
      layoutX?: number;
      layoutY?: number;
      tableShape?: "ronde" | "rectangulaire";
    },
  ) {
    try {
      const updated = await api.updateTable(Number(tableId), update);
      s.setTables((tables) =>
        tables.map((table) =>
          table.id === tableId
            ? {
                ...table,
                number: updated.tableNumber,
                zone: updated.zone,
                layoutX: updated.layoutX,
                layoutY: updated.layoutY,
                tableShape: updated.tableShape,
              }
            : table,
        ),
      );
      toast.success("Table modifiée");
    } catch {
      toast.error("Impossible de modifier cette table.");
    }
  }

  async function saveProduct(product: Product) {
    try {
      const updated = await api.updateProduct(product.id, {
        ...productDrafts[product.id],
        costPrice:
          costs[product.id] === "" || costs[product.id] === undefined
            ? null
            : Number(costs[product.id]),
      });
      s.setProducts((all) => all.map((item) => (item.id === product.id ? updated : item)));
      setProductDrafts((all) => {
        const next = { ...all };
        delete next[product.id];
        return next;
      });
      toast.success("Produit enregistré");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Modification impossible");
    }
  }

  async function uploadNewImage(file: File | undefined) {
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      toast.error("Image JPG/PNG/WebP de 5 Mo maximum");
      return;
    }
    setImageUploading(true);
    try {
      const uploaded = await api.uploadProductImage(file);
      setPImage(uploaded.filename);
      setImagePreview(uploaded.url);
      toast.success("Image envoyée au serveur");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Téléversement impossible");
    } finally {
      setImageUploading(false);
    }
  }

  async function uploadExistingImage(id: string, file: File | undefined) {
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      toast.error("Image JPG/PNG/WebP de 5 Mo maximum");
      return;
    }
    setProductImagesUploading((v) => ({ ...v, [id]: true }));
    try {
      const image = await api.uploadProductImage(file);
      const updated = await api.updateProduct(id, { image: image.filename });
      s.setProducts((all) => all.map((p) => (p.id === id ? updated : p)));
      setProductDrafts((d) => {
        const next = { ...d };
        if (next[id]) {
          const draft = { ...next[id] };
          delete draft.image;
          next[id] = draft;
        }
        return next;
      });
      toast.success("Photo du produit mise à jour");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Téléversement impossible");
    } finally {
      setProductImagesUploading((v) => ({ ...v, [id]: false }));
    }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pImage) {
      toast.error("Choisissez une photo pour ce produit.");
      return;
    }
    try {
      const product = await api.createProduct({
        name: pName,
        description: pDescription,
        price: Number(pPrice),
        costPrice: pCost === "" ? null : Number(pCost),
        category: pCategory,
        image: pImage,
        available: true,
        stockQuantity: null,
      });
      s.setProducts((all) => [...all, product]);
      setCosts((all) => ({ ...all, [product.id]: product.costPrice ?? "" }));
      setPName("");
      setPPrice("");
      setPCost("");
      setPDescription("");
      setPImage("");
      setImagePreview(null);
      toast.success("Produit ajouté");
    } catch {
      toast.error("Impossible d’ajouter ce produit pour le moment.");
    }
  }

  async function updateReservation(id: string, action: "confirm" | "refuse") {
    try {
      await (action === "confirm"
        ? api.confirmReservation(Number(id))
        : api.refuseReservation(Number(id)));
      if (action === "refuse") s.setReservations((all) => all.filter((r) => r.id !== id));
      await s.reloadReservations();
      toast.success(
        action === "confirm"
          ? "Réservation confirmée"
          : "Réservation refusée et retirée des réservations actives",
      );
    } catch {
      toast.error("Cette réservation ne peut plus être traitée.");
    }
  }

  async function modifyReservation(r: (typeof s.reservations)[number]) {
    const draft = reservationDrafts[r.id];
    if (!draft) {
      toast.info("Modifiez d'abord un champ de la réservation.");
      return;
    }
    try {
      const startsAt = new Date(`${draft.date}T${draft.time}:00+01:00`);
      if (!Number.isFinite(startsAt.getTime())) throw new Error("Date invalide");
      await api.updateReservation(Number(r.id), {
        startsAt: startsAt.toISOString(),
        partySize: draft.people,
        tableId: Number(draft.tableId),
      });
      s.reloadReservations();
      toast.success("Réservation modifiée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Impossible de modifier la réservation");
    }
  }

  async function reservationLifecycle(id: string, action: "cancel" | "complete") {
    if (
      !window.confirm(
        action === "cancel" ? "Annuler cette réservation ?" : "Terminer cette réservation ?",
      )
    )
      return;
    try {
      if (action === "cancel") await api.cancelReservation(Number(id));
      else await api.completeReservation(Number(id));
      s.setReservations((all) => all.filter((r) => r.id !== id));
      await s.reloadReservations();
      toast.success(action === "cancel" ? "Réservation annulée" : "Réservation terminée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action impossible");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <PageTitle title="Gestion du café" />
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-xl border bg-card p-2 sm:grid-cols-3 xl:grid-cols-5">
          <TabsTrigger value="overview">Vue d’ensemble</TabsTrigger>
          <TabsTrigger value="commandes">Commandes</TabsTrigger>
          <TabsTrigger value="paiements">Paiements</TabsTrigger>
          <TabsTrigger value="encaissements">Encaissements par employé</TabsTrigger>
          <TabsTrigger value="reclamations">Réclamations</TabsTrigger>
          <TabsTrigger value="statistiques">Statistiques</TabsTrigger>
          <TabsTrigger value="produits" className="gap-2 py-3">
            <Coffee className="h-4 w-4" /> Produits
          </TabsTrigger>
          <TabsTrigger value="tables" className="gap-2 py-3">
            <Armchair className="h-4 w-4" /> Tables
          </TabsTrigger>
          <TabsTrigger value="serveurs" className="gap-2 py-3">
            <Users className="h-4 w-4" /> Équipe
          </TabsTrigger>
          <TabsTrigger value="reservations" className="gap-2 py-3">
            <CalendarDays className="h-4 w-4" /> Réservations
          </TabsTrigger>
          <TabsTrigger value="fidelite" className="gap-2 py-3">
            <Gift className="h-4 w-4" /> Fidélité
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            {
              tab: "reservations",
              label: "Réservations en attente",
              count: s.reservations.filter((r) => r.status === "en_attente").length,
            },
            { tab: "tables", label: "Tables", count: s.tables.length },
            { tab: "produits", label: "Produits", count: s.products.length },
          ].map((x) => (
            <button
              key={x.tab}
              type="button"
              onClick={() => setActiveTab(x.tab)}
              className="rounded-xl border bg-card p-5 text-left"
            >
              <span className="block text-sm">{x.label}</span>
              <strong className="text-2xl">{x.count}</strong>
            </button>
          ))}
        </TabsContent>
        <TabsContent value="commandes" className="mt-5">
          <ManagerOrders />
        </TabsContent>
        <TabsContent value="encaissements" className="mt-5">
          <StaffFinance manager />
        </TabsContent>
        <TabsContent value="paiements" className="mt-5">
          <ManagerOrders payments />
        </TabsContent>
        <TabsContent value="reclamations" className="mt-5">
          <CustomerMessages manager />
        </TabsContent>
        <TabsContent value="statistiques" className="mt-5">
          <TablePerformance />
          <section
            className="mb-7 overflow-hidden rounded-[2rem] border border-[#dbc8b3] bg-card shadow-soft"
            aria-label="Recette journalière du café"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#493022] p-6 text-white">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#e8c7a6]">
                  Caisse · SmartCafé
                </p>
                <h2 className="mt-1 font-serif text-3xl">Recette par jour et shift</h2>
                <p className="mt-1 text-sm text-[#ecd4be]">
                  Encaissements réellement enregistrés, moins les remboursements.
                </p>
              </div>
              <Coffee className="h-10 w-10 text-[#e4b386]" aria-hidden="true" />
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-semibold">
                Date de caisse
                <Input
                  type="date"
                  aria-label="Choisir une date"
                  value={revenueDate}
                  onChange={(e) => setRevenueDate(e.target.value)}
                />
              </label>
              <label className="space-y-2 text-sm font-semibold">
                Shift
                <select
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  value={revenueShift}
                  onChange={(e) => setRevenueShift(e.target.value as "jour" | "matin" | "nuit")}
                >
                  <option value="jour">Journée complète (00h–00h)</option>
                  <option value="matin">Matin (06h–18h)</option>
                  <option value="nuit">Nuit (18h–06h lendemain)</option>
                </select>
              </label>
              <div className="rounded-2xl bg-[#f7eee3] p-6 sm:col-span-2">
                <p className="text-sm text-[#80614c]">Recette nette du créneau</p>
                <p className="mt-2 font-serif text-5xl font-semibold tabular-nums text-[#372216]">
                  {revenueBusy && !revenue ? "…" : revenue ? formatPrice(revenue.net) : "—"}
                </p>
                {revenue && (
                  <p className="mt-3 text-sm text-[#775943]">
                    {revenue.payments} encaissement(s) · {revenue.refunds} remboursement(s) ·{" "}
                    {formatPrice(revenue.received)} reçus · {formatPrice(revenue.refunded)}{" "}
                    remboursés
                  </p>
                )}
              </div>
              {revenueError && (
                <p role="alert" className="text-sm text-destructive sm:col-span-2">
                  {revenueError}
                </p>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Le shift de nuit commence à 18h le jour choisi et se termine à 06h le lendemain. Les
                heures suivent le fuseau de la base MySQL. Les anciennes commandes payées sans reçu
                de caisse ne sont pas comptées.
              </p>
            </div>
          </section>
          {serverError && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {serverError}
            </p>
          )}
        </TabsContent>

        <TabsContent value="produits" className="mt-6 space-y-4">
          <div>
            <h2 className="text-xl font-semibold">Carte des produits</h2>
            <p className="text-sm text-muted-foreground">
              Ajoutez, modifiez ou supprimez les produits. Importez leurs photos depuis votre
              ordinateur.
            </p>
          </div>
          <CoffeeFlavorManager products={s.products} />
          {s.productsError && (
            <p className="text-sm text-destructive">
              La carte est temporairement indisponible. Réessayez dans quelques instants.
            </p>
          )}
          <form
            className="grid gap-4 rounded-[2rem] border border-[#e8d7c4] bg-gradient-to-br from-white to-[#fff6ec] p-5 shadow-lg md:grid-cols-2 xl:grid-cols-4"
            onSubmit={addProduct}
          >
            <h3 className="font-serif text-2xl font-semibold text-[#3c281e] md:col-span-2 xl:col-span-4">
              Ajouter une spécialité
            </h3>
            <Input
              required
              placeholder="Nom du produit"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="flex-1 min-w-40"
            />
            <textarea
              required
              maxLength={255}
              aria-label="Description du produit"
              placeholder="Description détaillée, ingrédients et saveurs…"
              value={pDescription}
              onChange={(e) => setPDescription(e.target.value)}
              className="min-h-24 rounded-xl border border-input bg-background px-4 py-3 text-sm md:col-span-2 xl:col-span-2"
            />
            <Input
              required
              placeholder="Prix DT"
              type="number"
              min="0"
              step="0.01"
              value={pPrice}
              onChange={(e) => setPPrice(e.target.value)}
            />
            <Input
              placeholder="Coût d’achat DT (optionnel)"
              type="number"
              min="0"
              step="0.01"
              value={pCost}
              onChange={(e) => setPCost(e.target.value)}
            />

            <select
              className="rounded-md border bg-background px-3"
              value={pCategory}
              onChange={(e) => setPCategory(e.target.value as Category)}
            >
              <option value="cafes">Cafés</option>
              <option value="boissons">Boissons</option>
              <option value="patisseries">Pâtisseries</option>
            </select>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 px-3 py-2 text-sm hover:bg-primary/10">
              <UploadCloud className="h-4 w-4" />{" "}
              {imageUploading
                ? "Importation..."
                : pImage
                  ? "Image importée ✓"
                  : "Importer une image"}
              <input
                aria-label="Choisir une image du produit"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={imageUploading}
                onChange={(e) => void uploadNewImage(e.target.files?.[0])}
              />
            </label>
            <Button type="submit" className="rounded-xl" disabled={imageUploading || !pImage}>
              Ajouter le produit
            </Button>
            {imagePreview && (
              <div className="md:col-span-6 flex items-center gap-3 rounded-xl bg-secondary/40 p-2">
                <img
                  src={imagePreview}
                  alt="Aperçu de l'image sélectionnée"
                  className="h-16 w-16 rounded-xl object-cover"
                />
                <span className="text-sm text-muted-foreground">
                  Cette photo sera utilisée pour ce produit uniquement.
                </span>
              </div>
            )}
          </form>
          {s.products.map((p) => (
            <form
              key={p.id}
              {...resourceAttributes("product", p.id)}
              className={`${card} grid items-center gap-3 border border-primary/10 sm:grid-cols-2 xl:grid-cols-4`}
              onSubmit={(event) => {
                event.preventDefault();
                void saveProduct(p);
              }}
            >
              <div className="flex items-center gap-3 sm:col-span-2 xl:col-span-1">
                {p.image ? (
                  <img
                    src={p.image}
                    alt={p.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/smartcafe-icon.svg";
                    }}
                    className="h-20 w-20 shrink-0 rounded-2xl bg-secondary object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-secondary text-muted-foreground"
                  >
                    <ImagePlus className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <p className="text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.stockQuantity === 0
                      ? "Rupture de stock"
                      : p.available
                        ? "Au menu"
                        : "Masqué au client"}
                  </p>
                </div>
              </div>
              <Input
                value={productDrafts[p.id]?.name ?? p.name}
                onChange={(e) =>
                  setProductDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], name: e.target.value } }))
                }
              />
              <Input
                value={productDrafts[p.id]?.description ?? p.description}
                onChange={(e) =>
                  setProductDrafts((d) => ({
                    ...d,
                    [p.id]: { ...d[p.id], description: e.target.value },
                  }))
                }
              />
              <Input
                type="number"
                step="0.01"
                min="0"
                value={productDrafts[p.id]?.price ?? p.price}
                onChange={(e) =>
                  setProductDrafts((d) => ({
                    ...d,
                    [p.id]: { ...d[p.id], price: Number(e.target.value) },
                  }))
                }
              />
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="Coût d’achat"
                value={costs[p.id] ?? ""}
                onChange={(e) =>
                  setCosts((d) => ({
                    ...d,
                    [p.id]: e.target.value === "" ? "" : Number(e.target.value),
                  }))
                }
              />
              <select
                className="rounded-md border bg-background px-3"
                value={productDrafts[p.id]?.category ?? p.category}
                onChange={(e) =>
                  setProductDrafts((d) => ({
                    ...d,
                    [p.id]: { ...d[p.id], category: e.target.value as Category },
                  }))
                }
              >
                <option value="cafes">Cafés</option>
                <option value="boissons">Boissons</option>
                <option value="patisseries">Pâtisseries</option>
              </select>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/20 bg-secondary/40 px-2 py-2 text-xs hover:bg-primary/10">
                <ImagePlus className="h-4 w-4" />{" "}
                {productImagesUploading[p.id] ? "Envoi..." : "Changer la photo"}
                <input
                  aria-label={`Changer la photo de ${p.name}`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={productImagesUploading[p.id]}
                  onChange={(e) => void uploadExistingImage(p.id, e.target.files?.[0])}
                />
              </label>
              <div className="flex items-center text-xs text-muted-foreground">
                Photo personnelle · Nom · Description · Prix
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" type="submit">
                  Modifier
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Retirer ${p.name} du catalogue ? Les anciennes commandes seront conservées.`,
                      )
                    )
                      return;
                    void api
                      .deleteProduct(p.id)
                      .then(() => {
                        s.setProducts((all) => all.filter((x) => x.id !== p.id));
                        toast.success("Produit supprimé");
                      })
                      .catch((e) =>
                        toast.error(e instanceof Error ? e.message : "Suppression impossible"),
                      );
                  }}
                >
                  <Trash2 className="mr-1 h-4 w-4" /> Supprimer
                </Button>
              </div>
            </form>
          ))}
        </TabsContent>

        <TabsContent value="tables" className="mt-6 space-y-4">
          <TablePresenceRequests />
          <FloorPlanEditor />
          <div>
            <h2 className="text-xl font-semibold">Plan et gestion des tables</h2>
            <p className="text-sm text-muted-foreground">
              Ajoutez, modifiez ou supprimez les tables (suppression protégée si un historique
              existe).
            </p>
          </div>
          <form className={`${card} grid gap-2 md:grid-cols-4`} onSubmit={addTable}>
            <Input
              required
              type="number"
              min={1}
              placeholder="Numéro"
              value={tableNumber}
              onChange={(event) => setTableNumber(event.target.value)}
            />
            <Input
              required
              type="number"
              min={1}
              placeholder="Capacité"
              value={tableCapacity}
              onChange={(event) => setTableCapacity(event.target.value)}
            />
            <select
              required
              className="rounded-md border bg-background px-3"
              value={tableZone}
              onChange={(event) => setTableZone(event.target.value)}
            >
              <option value="salle">Salle</option>
              <option value="terrasse">Terrasse</option>
              <option value="salon">Salon</option>
            </select>
            <Button type="submit">Ajouter la table</Button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {s.tables.map((t) => (
              <div
                key={t.id}
                {...resourceAttributes("table", t.id)}
                className={`${card} flex flex-wrap items-center justify-between gap-3 border border-primary/10`}
              >
                <div>
                  <Input
                    type="number"
                    min={1}
                    defaultValue={t.number}
                    onBlur={(event) => {
                      if (Number(event.target.value) !== t.number)
                        void updateTable(t.id, { tableNumber: Number(event.target.value) });
                    }}
                  />
                  <select
                    className="mt-1 rounded-md border bg-background px-2 py-1 text-xs"
                    value={t.zone.toLowerCase()}
                    onChange={(event) => void updateTable(t.id, { zone: event.target.value })}
                  >
                    <option value="salle">Salle</option>
                    <option value="terrasse">Terrasse</option>
                    <option value="salon">Salon</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="text-xs">
                    X (%)
                    <Input
                      className="w-16"
                      aria-label={`Position horizontale table ${t.number}`}
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={t.layoutX ?? 20}
                      onBlur={(e) => {
                        const x = Number(e.target.value);
                        if (Number.isInteger(x) && x >= 0 && x <= 100 && x !== t.layoutX)
                          void updateTable(t.id, { layoutX: x });
                      }}
                    />
                  </label>
                  <label className="text-xs">
                    Y (%)
                    <Input
                      className="w-16"
                      aria-label={`Position verticale table ${t.number}`}
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={t.layoutY ?? 20}
                      onBlur={(e) => {
                        const y = Number(e.target.value);
                        if (Number.isInteger(y) && y >= 0 && y <= 100 && y !== t.layoutY)
                          void updateTable(t.id, { layoutY: y });
                      }}
                    />
                  </label>
                  <select
                    aria-label={`Forme table ${t.number}`}
                    className="rounded-md border bg-background px-2 py-2 text-xs"
                    value={t.tableShape ?? "rectangulaire"}
                    onChange={(e) =>
                      void updateTable(t.id, {
                        tableShape: e.target.value as "ronde" | "rectangulaire",
                      })
                    }
                  >
                    <option value="rectangulaire">Rectangulaire</option>
                    <option value="ronde">Ronde</option>
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={t.seats <= 1}
                    onClick={() => void changeCapacity(t.id, t.seats - 1)}
                  >
                    −
                  </Button>
                  {t.seats} pl.
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void changeCapacity(t.id, t.seats + 1)}
                  >
                    +
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      if (!window.confirm(`Retirer du catalogue la table ${t.number} ?`)) return;
                      void api
                        .deleteTable(Number(t.id))
                        .then(() => {
                          s.setTables((all) => all.filter((item) => item.id !== t.id));
                          toast.success("Table supprimée");
                        })
                        .catch((e) =>
                          toast.error(e instanceof Error ? e.message : "Suppression impossible"),
                        );
                    }}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Supprimer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="serveurs" className="mt-6 space-y-4">
          <div>
            <h2 className="text-xl font-semibold">Gestion de l’équipe</h2>
            <p className="text-sm text-muted-foreground">
              Créez, modifiez et supprimez des comptes Serveur et Barista (historique protégé).
            </p>
          </div>
          {serverError && (
            <p role="alert" className="text-sm text-destructive">
              {serverError}
            </p>
          )}
          <form className={`${card} grid gap-2 md:grid-cols-4`} onSubmit={createServer}>
            <Input
              required
              minLength={2}
              placeholder="Nom complet"
              value={srv}
              onChange={(e) => setSrv(e.target.value)}
            />
            <Input
              required
              type="email"
              placeholder="E-mail"
              value={serverEmail}
              onChange={(e) => setServerEmail(e.target.value)}
            />
            <Input
              required
              minLength={8}
              type="password"
              placeholder="Mot de passe"
              value={serverPassword}
              onChange={(e) => setServerPassword(e.target.value)}
            />
            <label className="text-sm">
              Rôle
              <select
                className="block w-full rounded-md border p-2"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as ServerAccount["role"])}
              >
                <option value="serveur">Serveur</option>
                <option value="barista">Barista</option>
              </select>
            </label>
            <Button type="submit">Créer le compte</Button>
          </form>
          {serverAccounts.map((v) => (
            <div
              key={v.id}
              className={`${card} flex flex-wrap items-center justify-between gap-3 border border-primary/10`}
            >
              <div className="text-sm font-medium">
                {v.role === "barista" ? "Barista" : "Serveur"} · {v.active ? "Actif" : "Inactif"}
              </div>
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <Input
                  value={serverDrafts[v.id]?.name ?? v.name}
                  onChange={(e) =>
                    setServerDrafts((d) => ({
                      ...d,
                      [v.id]: {
                        name: e.target.value,
                        email: d[v.id]?.email ?? v.email,
                        password: d[v.id]?.password ?? "",
                      },
                    }))
                  }
                />
                <Input
                  type="email"
                  value={serverDrafts[v.id]?.email ?? v.email}
                  onChange={(e) =>
                    setServerDrafts((d) => ({
                      ...d,
                      [v.id]: {
                        name: d[v.id]?.name ?? v.name,
                        email: e.target.value,
                        password: d[v.id]?.password ?? "",
                      },
                    }))
                  }
                />
                <Input
                  type="password"
                  placeholder="Nouveau mot de passe"
                  value={serverDrafts[v.id]?.password ?? ""}
                  onChange={(e) =>
                    setServerDrafts((d) => ({
                      ...d,
                      [v.id]: {
                        name: d[v.id]?.name ?? v.name,
                        email: d[v.id]?.email ?? v.email,
                        password: e.target.value,
                      },
                    }))
                  }
                />
                <Button type="button" onClick={() => void updateServer(v)}>
                  Enregistrer
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void api
                    .setStaffActive(v.id, !v.active)
                    .then(() =>
                      setServerAccounts((all) =>
                        all.map((a) => (a.id === v.id ? { ...a, active: !v.active } : a)),
                      ),
                    )
                    .catch((e) =>
                      toast.error(e instanceof Error ? e.message : "Modification impossible"),
                    )
                }
              >
                {v.active ? "Désactiver" : "Réactiver"}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  if (!window.confirm(`Supprimer le compte ${v.name} ?`)) return;
                  void api
                    .deleteServerAccount(v.id)
                    .then(() => {
                      setServerAccounts((all) => all.filter((a) => a.id !== v.id));
                      toast.success("Compte supprimé");
                    })
                    .catch((e) =>
                      toast.error(e instanceof Error ? e.message : "Suppression impossible"),
                    );
                }}
              >
                <Trash2 className="mr-1 h-4 w-4" /> Supprimer
              </Button>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="reservations" className="mt-5 space-y-4">
          {target?.resource === "reservation" &&
            target.id &&
            !s.reservations.some((r) => r.id === target.id) && (
              <p role="status">Cette réservation n’est plus disponible.</p>
            )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-soft">
            <div>
              <h2 className="text-xl font-semibold">Réservations</h2>
            </div>
            <Button variant="outline" onClick={s.reloadReservations}>
              <RefreshCcw className="mr-2 h-4 w-4" /> Actualiser
            </Button>
          </div>
          <section
            aria-label="Calendrier des réservations"
            className="rounded-2xl border border-primary/10 bg-card p-5 shadow-soft"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">Calendrier des réservations</h3>
                <p className="text-sm text-muted-foreground">
                  Choisissez un jour pour voir les réservations par table et créneau.
                </p>
              </div>
              <div className="flex items-end gap-2">
                <label className="text-xs font-medium">
                  Date
                  <Input
                    type="date"
                    value={calendarDay}
                    onChange={(e) => {
                      setCalendarDay(e.target.value);
                      setCalendarView(true);
                    }}
                  />
                </label>
                <Button variant="outline" onClick={() => setCalendarView((v) => !v)}>
                  {calendarView ? "Toutes les dates" : "Afficher le jour"}
                </Button>
              </div>
            </div>
            {calendarView && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {s.tables.map((t) => {
                  const slots = s.reservations
                    .filter(
                      (r) =>
                        r.tableId === t.id &&
                        r.date === calendarDay &&
                        ["en_attente", "confirmee"].includes(r.status),
                    )
                    .sort((a, b) => a.time.localeCompare(b.time));
                  return (
                    <div key={t.id} className="rounded-xl border bg-background/60 p-3">
                      <p className="font-semibold">
                        Table {t.number} · {t.seats} places
                      </p>
                      <p className="text-xs text-muted-foreground">{t.zone}</p>
                      {slots.length === 0 ? (
                        <p className="mt-2 text-sm text-emerald-700">Aucune réservation ce jour</p>
                      ) : (
                        slots.map((r) => (
                          <div key={r.id} className="mt-2 rounded-lg bg-secondary/70 p-2 text-sm">
                            <strong>{r.time}</strong> · {r.clientName}
                            <p className="text-xs">
                              {r.people} pers. · {reservationStatusLabels[r.status]}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          {s.reservationsError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive p-3 text-sm text-destructive"
            >
              {s.reservationsError}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-2"
                onClick={() => void s.reloadReservations()}
              >
                Réessayer
              </Button>
            </div>
          )}
          {!s.reservationsError &&
            s.reservations.filter(
              (r) =>
                (target?.resource === "reservation" &&
                  target.id === r.id &&
                  activeTab === "reservations") ||
                (!["refusee", "annulee", "terminee"].includes(r.status) &&
                  (!calendarView || r.date === calendarDay)),
            ).length === 0 && (
              <p className="rounded-2xl bg-card p-6 text-sm text-muted-foreground">
                Aucune réservation enregistrée pour le moment.
              </p>
            )}
          {s.reservations
            .filter(
              (r) =>
                (target?.resource === "reservation" &&
                  target.id === r.id &&
                  activeTab === "reservations") ||
                (!["refusee", "annulee", "terminee"].includes(r.status) &&
                  (!calendarView || r.date === calendarDay)),
            )
            .map((r) => {
              const draft = reservationDrafts[r.id] ?? {
                date: r.date,
                time: r.time,
                people: r.people,
                tableId: r.tableId,
              };
              const canEdit = ["en_attente", "confirmee"].includes(r.status);
              const onChange = (part: Partial<typeof draft>) =>
                setReservationDrafts((all) => ({ ...all, [r.id]: { ...draft, ...part } }));
              return (
                <div
                  key={r.id}
                  {...resourceAttributes("reservation", r.id)}
                  className="rounded-2xl border border-primary/10 bg-card p-5 shadow-soft"
                >
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{r.clientName}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.reference ?? `Réservation ${r.id}`} · {r.email}
                      </p>
                    </div>
                    <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                      {reservationStatusLabels[r.status]}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-xs text-muted-foreground">
                      Date
                      <Input
                        aria-label="Date de réservation"
                        type="date"
                        disabled={!canEdit}
                        value={draft.date}
                        onChange={(e) => onChange({ date: e.target.value })}
                      />
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Heure
                      <Input
                        aria-label="Heure de réservation"
                        type="time"
                        disabled={!canEdit}
                        value={draft.time}
                        onChange={(e) => onChange({ time: e.target.value })}
                      />
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Personnes
                      <Input
                        aria-label="Nombre de personnes"
                        type="number"
                        min={1}
                        max={30}
                        disabled={!canEdit}
                        value={draft.people}
                        onChange={(e) => onChange({ people: Number(e.target.value) })}
                      />
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Table
                      <select
                        aria-label="Table réservée"
                        className="mt-1 flex h-9 w-full rounded-md border bg-background px-3 text-sm"
                        disabled={!canEdit}
                        value={draft.tableId}
                        onChange={(e) => onChange({ tableId: e.target.value })}
                      >
                        {s.tables.map((t) => (
                          <option key={t.id} value={t.id}>
                            T{t.number} · {t.seats} places
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canEdit && (
                      <Button size="sm" variant="outline" onClick={() => void modifyReservation(r)}>
                        Enregistrer les modifications
                      </Button>
                    )}
                    {r.status === "en_attente" && (
                      <>
                        <Button size="sm" onClick={() => void updateReservation(r.id, "confirm")}>
                          <CheckCircle2 className="mr-1 h-4 w-4" /> Confirmer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void updateReservation(r.id, "refuse")}
                        >
                          Refuser
                        </Button>
                      </>
                    )}
                    {r.status === "confirmee" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void reservationLifecycle(r.id, "complete")}
                      >
                        <Clock3 className="mr-1 h-4 w-4" /> Terminer
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => void reservationLifecycle(r.id, "cancel")}
                      >
                        Annuler
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
        </TabsContent>

        <TabsContent value="fidelite" className="mt-6 space-y-5">
          <div className="rounded-[2rem] border border-primary/10 bg-gradient-to-br from-[#2c1d15] to-[#68472e] p-7 text-white shadow-lg">
            <div className="flex items-center gap-2">
              <Coins className="h-6 w-6 text-[#e8bd8b]" />
              <h2 className="font-serif text-2xl font-semibold">Programme de fidélité</h2>
            </div>
            <p className="mt-2 max-w-xl text-sm text-[#f0dcc9]">
              Un programme simple : les clients gagnent des points après paiement et les échangent
              contre vos récompenses.
            </p>
          </div>
          {loyaltyError && (
            <div role="alert" className="rounded-xl border border-destructive p-4 text-destructive">
              {loyaltyError}
              <Button
                size="sm"
                variant="outline"
                className="ml-3"
                onClick={() => void reloadLoyalty()}
              >
                Réessayer
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-4">
            <div className="min-w-48 flex-1">
              <label className="text-xs font-medium">Vérifier les points d'un client</label>
              <Input
                className="mt-2"
                type="email"
                value={bonusEmail}
                onChange={(e) => setBonusEmail(e.target.value)}
                placeholder="E-mail du compte client"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!bonusEmail.trim() || loyaltyBusy}
              onClick={() =>
                void api
                  .lookupClientPoints(bonusEmail.trim())
                  .then(setVerifiedClient)
                  .catch((e) => toast.error(e instanceof Error ? e.message : "Compte introuvable"))
              }
            >
              Vérifier le solde
            </Button>
          </div>
          {verifiedClient && (
            <div
              className="rounded-2xl border border-[#b8d0b7] bg-[#f0f8ef] p-4 text-sm text-[#225332]"
              role="status"
            >
              <strong>Solde vérifié : {verifiedClient.points} points</strong> ·{" "}
              {verifiedClient.clientName} ({verifiedClient.email}). Le client doit ouvrir ce même
              compte pour retrouver les points.
            </div>
          )}
          <form onSubmit={grantPoints} className={`${card} space-y-4 border border-primary/10`}>
            <div>
              <h3 className="font-serif text-xl font-semibold">Ajouter des points à un client</h3>
              <p className="text-sm text-muted-foreground">
                Retrouvez son compte avec son e-mail. Le solde est mis à jour immédiatement et
                conservé en base.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="min-w-0 flex-1 text-sm font-medium">
                E-mail du client
                <Input
                  type="email"
                  className="mt-2"
                  required
                  value={bonusEmail}
                  onChange={(e) => setBonusEmail(e.target.value)}
                  placeholder="client@exemple.com"
                />
              </label>
              <label className="w-full text-sm font-medium sm:w-32">
                Points
                <Input
                  type="number"
                  className="mt-2"
                  min="1"
                  max="10000"
                  step="1"
                  required
                  value={bonusPoints}
                  onChange={(e) => setBonusPoints(e.target.value)}
                />
              </label>
              <Button type="submit" disabled={loyaltyBusy}>
                Ajouter les points
              </Button>
            </div>
          </form>
          <form
            onSubmit={saveLoyaltySettings}
            className={`${card} flex flex-wrap items-end gap-3 border border-primary/10`}
          >
            <label className="flex-1 text-sm font-medium">
              Points attribués par dinar encaissé
              <Input
                className="mt-2"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={pointsPerDt}
                onChange={(e) => setPointsPerDt(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={loyaltyBusy}>
              Enregistrer le taux
            </Button>
          </form>
          <CreateRewardForm onCreated={reloadLoyalty} disabled={loyaltyBusy} />
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {rewards.filter((r) => r.active).length === 0 && !loyaltyError && (
              <p className="text-sm text-muted-foreground">Aucune récompense disponible.</p>
            )}
            {rewards
              .filter((reward) => reward.active)
              .map((reward) => (
                <div key={reward.id} className={`${card} border border-primary/10`}>
                  <div className="flex items-start justify-between gap-2">
                    <strong>{reward.name}</strong>
                    <span className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">
                      {reward.pointsCost} points
                    </span>
                  </div>
                  <p className="mt-2 min-h-10 text-sm text-muted-foreground">
                    {reward.description || "Sans description"}
                  </p>
                  <p className="mt-2 text-xs">Disponible pour les clients</p>
                  <div className="mt-3 grid gap-2">
                    <label className="text-xs text-muted-foreground">
                      Nom
                      <Input
                        maxLength={100}
                        value={rewardDrafts[reward.id]?.name ?? reward.name}
                        onChange={(e) =>
                          setRewardDrafts((prev) => ({
                            ...prev,
                            [reward.id]: {
                              name: e.target.value,
                              description: prev[reward.id]?.description ?? reward.description,
                              pointsCost: prev[reward.id]?.pointsCost ?? reward.pointsCost,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Description
                      <Input
                        maxLength={500}
                        value={rewardDrafts[reward.id]?.description ?? reward.description}
                        onChange={(e) =>
                          setRewardDrafts((prev) => ({
                            ...prev,
                            [reward.id]: {
                              name: prev[reward.id]?.name ?? reward.name,
                              description: e.target.value,
                              pointsCost: prev[reward.id]?.pointsCost ?? reward.pointsCost,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="text-xs text-muted-foreground">
                      Points
                      <Input
                        type="number"
                        min={1}
                        step={1}
                        value={rewardDrafts[reward.id]?.pointsCost ?? reward.pointsCost}
                        onChange={(e) =>
                          setRewardDrafts((prev) => ({
                            ...prev,
                            [reward.id]: {
                              name: prev[reward.id]?.name ?? reward.name,
                              description: prev[reward.id]?.description ?? reward.description,
                              pointsCost: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!rewardDrafts[reward.id] || loyaltyBusy}
                        onClick={() => void updateRewardDetails(reward.id)}
                      >
                        Enregistrer
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={loyaltyBusy}
                        onClick={() => void removeReward(reward.id)}
                      >
                        <Trash2 className="mr-1 h-4 w-4" />
                        Supprimer
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { FeedbackAlert, FieldFeedback } from "@/components/shared/FeedbackAlert";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, ShoppingBag, ArrowUpRight, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApprovalStatusCard } from "@/components/shared/OrderApprovals";
import { useMyApprovals } from "@/hooks/use-my-approvals";
import { useNotificationFocus } from "@/lib/notification-navigation";
import { ProductCard } from "@/components/menu/ProductCard";
import { formatPrice, orderTotal, useStore } from "@/lib/store";
import { flavorsForProduct, flavorKey, selectedFlavor } from "@/lib/coffee-flavors";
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
  const notifications = useGuestNotifications();
  const {
    products,
    productsLoading,
    productsError,
    cart,
    addToCart,
    removeFromCart,
    changeCartOption,
    clearCart,
    setOrders,
    tables,
    tablesLoaded,
    coffeeFlavors = [],
    coffeeFlavorsError,
    user,
    reloadProducts,
  } = useStore();
  const myApprovals = useMyApprovals(user?.role === "client");
  useNotificationFocus("/menu");
  const approval = user?.role === "client" ? myApprovals.rows[0] : notifications.approval;
  const pendingApproval = approval?.status === "pending" || approval?.status === "authorized";
  const observed = useRef<{ id: number; status: string } | null>(null);
  const approvalId = approval?.id;
  const approvalStatus = approval?.status;
  useEffect(() => {
    if (approvalId !== undefined && approvalStatus !== undefined) {
      if (
        observed.current?.id === approvalId &&
        ["pending", "authorized"].includes(observed.current.status) &&
        approvalStatus === "approved"
      ) {
        clearCart();
        reloadProducts();
        setGuestName("");
      }
      observed.current = { id: approvalId, status: approvalStatus };
    }
  }, [approvalId, approvalStatus, clearCart, reloadProducts]);
  const [selectedTable, setSelectedTable] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const list = products.filter(
    (p) =>
      p.available &&
      (cat === "all" || p.category === cat) &&
      `${p.name} ${p.description}`
        .toLocaleLowerCase("fr")
        .includes(search.trim().toLocaleLowerCase("fr")),
  );
  const invalidOption = cart.some((item) => {
    const product = products.find((p) => p.id === item.productId);
    return (
      !product ||
      (item.option &&
        item.option !== "standard" &&
        !selectedFlavor(coffeeFlavors, product, item.option))
    );
  });
  const total =
    orderTotal(cart, products) +
    cart.reduce((sum, item) => {
      const p = products.find((p) => p.id === item.productId);
      return sum + item.qty * (p ? (selectedFlavor(coffeeFlavors, p, item.option)?.price ?? 0) : 0);
    }, 0);
  const [lastOrder, setLastOrder] = useState<string | null>(null);
  const [guestTracking, setGuestTracking] = useState<{
    reference: string;
    trackingToken: string;
    guestName: string;
  } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paired, setPaired] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState("");
  const accessLock = useRef(false);
  const [presence, setPresence] = useState<{ secret: string; status: string } | null>(null);
  const presenceSecret = useRef("");
  function resetPresence() {
    presenceSecret.current = "";
    setPresence(null);
    setCodeSent(false);
    setEmailCode("");
    setAccessError("");
  }
  async function requestPresence() {
    if (accessLock.current || !selectedTable) return;
    accessLock.current = true;
    setAccessBusy(true);
    setAccessError("");
    try {
      const secret =
        presenceSecret.current ||
        Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
      presenceSecret.current = secret;
      const r = await api.requestPresence(
        Number(selectedTable),
        user?.email ?? guestEmail.trim(),
        user?.name ?? guestName.trim(),
        secret,
      );
      if (presenceSecret.current === secret) setPresence({ secret, status: r.status });
    } catch (e) {
      setAccessError(e instanceof Error ? e.message : "Demande indisponible.");
    } finally {
      accessLock.current = false;
      setAccessBusy(false);
    }
  }
  const presenceKey = presence?.secret;
  const presenceStatus = presence?.status;
  useEffect(() => {
    if (!presenceKey || presenceStatus !== "pending") return;
    let active = true;
    const secret = presenceKey;
    async function check() {
      try {
        const r = await api.presenceStatus(secret);
        if (active && presenceSecret.current === secret) setPresence({ secret, status: r.status });
      } catch {
        /* retry, never approve locally */
      }
    }
    const timer = window.setInterval(() => void check(), 2500);
    void check();
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [presenceKey, presenceStatus]);

  // A presence approval triggers authorization once; a failed request is retried manually.
  const authorizeOnApproval = useRef(() => {});
  authorizeOnApproval.current = () => {
    if (!paired && !codeSent) void authorizeAccess(user?.role === "client" ? "client" : "request");
  };
  useEffect(() => {
    if (presenceKey && presenceStatus === "approved") authorizeOnApproval.current();
  }, [presenceKey, presenceStatus]);

  useEffect(() => {
    let active = true;
    setPaired(false);
    setSelectedTable("");
    resetPresence();
    setGuestEmail("");
    setCodeSent(false);
    setEmailCode("");
    setAccessError("");
    void api
      .currentTable()
      .then((result) => {
        if (active && result.tableId) {
          setSelectedTable(String(result.tableId));
          setPaired(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);
  const selectedSnapshot = tables.find((t) => t.id === selectedTable);
  const snapshotId = selectedSnapshot?.id;
  const snapshotStatus = selectedSnapshot?.status;
  const snapshotCleanliness = selectedSnapshot?.cleanliness;
  const snapshotOccupiedSince = selectedSnapshot?.occupiedSince;
  useEffect(() => {
    if (!selectedTable || !tablesLoaded || accessBusy || submitting) return;
    if (
      !snapshotId ||
      snapshotCleanliness !== "propre" ||
      !snapshotStatus ||
      !["libre", "occupee"].includes(snapshotStatus)
    ) {
      setPaired(false);
      resetPresence();
      setSelectedTable("");
      setAccessError("Cette table n’est plus disponible. Veuillez sélectionner une autre table.");
      return;
    }
    if (paired) {
      let active = true;
      void api
        .currentTable()
        .then((r) => {
          if (active && String(r.tableId) !== selectedTable) {
            setPaired(false);
            resetPresence();
            setAccessError("Autorisation de table expirée. Veuillez demander un nouvel accès.");
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [
    selectedTable,
    snapshotStatus,
    snapshotCleanliness,
    snapshotId,
    snapshotOccupiedSince,
    tablesLoaded,
    paired,
    accessBusy,
    submitting,
  ]);
  async function authorizeAccess(action: "request" | "verify" | "client") {
    if (accessLock.current || !selectedTable) return;
    accessLock.current = true;
    setAccessBusy(true);
    setAccessError("");
    try {
      if (action === "request") {
        await api.requestTableEmail(Number(selectedTable), guestEmail.trim());
        setCodeSent(true);
        setEmailCode("");
        toast.success("Code envoyé à votre adresse e-mail.");
      } else {
        const result =
          action === "client"
            ? await api.activateClientTable(Number(selectedTable))
            : await api.verifyTableEmail(Number(selectedTable), guestEmail.trim(), emailCode);
        setSelectedTable(String(result.tableId));
        setPaired(true);
        setEmailCode("");
        setCodeSent(false);
        toast.success("Table autorisée. Vous pouvez commander.");
      }
    } catch (e) {
      setAccessError(e instanceof Error ? e.message : "Vérification indisponible.");
    } finally {
      accessLock.current = false;
      setAccessBusy(false);
    }
  }
  const lock = useRef(false);
  const request = useRef<{ payload: string; key: string } | null>(null);

  async function checkout() {
    if (!selectedTable) return;
    if (lock.current || pendingApproval || invalidOption) return;
    if (!paired) {
      toast.error("Vérifiez votre autorisation de table.");
      return;
    }
    if (!user && guestName.trim().length < 2) {
      toast.error("Indiquez votre nom pour suivre votre commande.");
      return;
    }
    if (user && user.role !== "client") {
      toast.error("Pour commander, utilisez un compte client ou déconnectez-vous.");
      return;
    }
    lock.current = true;
    setSubmitting(true);
    try {
      const base = {
        tableId: Number(selectedTable),
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.qty,
          option: item.option ?? "standard",
        })),
      };
      const payload = JSON.stringify({ ...base, guestName: user ? null : guestName.trim() });
      if (request.current?.payload !== payload) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6]! & 15) | 64;
        bytes[8] = (bytes[8]! & 63) | 128;
        const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        request.current = {
          payload,
          key: h.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5"),
        };
      }
      const data = { ...base, requestKey: request.current.key };
      const created =
        user?.role === "client"
          ? await api.createOrder(data)
          : await api.createGuestOrder({ ...data, guestName: guestName.trim() });
      request.current = null;
      if ("approval" in created) {
        setLastOrder(null);
        setGuestTracking(null);
        if (user?.role === "client") {
          myApprovals.setRows((old) => [
            created.approval,
            ...old.filter((r) => r.id !== created.approval.id),
          ]);
          void myApprovals.refresh();
        } else notifications.trackApproval(created.approval);
        toast.info("Demande de validation enregistrée.");
        return;
      }
      if (!user && notifications.approval?.status !== "pending") notifications.trackApproval(null);
      if ("trackingToken" in created && typeof created.trackingToken === "string") {
        const tracking = {
          reference: created.reference,
          trackingToken: created.trackingToken,
          guestName: guestName.trim(),
        };
        setGuestTracking(tracking);
        notifications.trackOrder({
          guestName: tracking.guestName,
          trackingToken: tracking.trackingToken,
        });
      } else {
        setGuestTracking(null);
      }
      setOrders((all) => [
        {
          id: String(created.id),
          tableId: String(created.tableId),
          clientName: `Table ${created.tableId}`,
          items: created.items.map((item) => ({ productId: item.productId, qty: item.quantity })),
          status: created.status,
          createdAt: new Date(created.createdAt).toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
        ...all,
      ]);
      clearCart();
      setGuestName("");
      reloadProducts();
      setLastOrder(created.reference);
      toast.success(`Commande ${created.reference} enregistrée.`);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Commande impossible.");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <section className="relative mb-8 overflow-hidden rounded-[2rem] bg-[#4d3022] p-7 text-white shadow-sm sm:p-11">
        <div className="relative max-w-2xl">
          <h1 className="mt-5 font-serif text-5xl font-semibold sm:text-6xl">
            À chaque envie, son café.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-7 text-[#eeddd0] sm:text-base">
            Cafés de spécialité, boissons fraîches et pâtisseries. Commandez à votre table, avec ou
            sans compte.
          </p>
        </div>
      </section>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-serif text-3xl font-semibold">Notre sélection</h2>
        <span className="rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          {list.length} spécialités
        </span>
      </div>
      <label className="mb-5 flex max-w-md items-center gap-2 rounded-2xl border bg-card px-4 py-2.5 shadow-sm">
        <Search className="h-4 w-4 text-muted-foreground" />
        <span className="sr-only">Rechercher un produit</span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un café, une boisson, une douceur…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="mb-6 flex flex-wrap gap-2">
        {(["all", "cafes", "boissons", "patisseries"] as const).map((c) => (
          <Button
            key={c}
            variant={cat === c ? "default" : "outline"}
            size="sm"
            className="rounded-full"
            onClick={() => setCat(c)}
          >
            {c === "all" ? "Tout" : categoryLabels[c]}
          </Button>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {productsLoading && (
            <p className="text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">
              Nous préparons la carte…
            </p>
          )}
          {productsError && (
            <p className="text-sm text-destructive sm:col-span-2 xl:col-span-3">
              Le menu est momentanément indisponible. Veuillez actualiser la page dans quelques
              instants.
            </p>
          )}
          {!productsLoading && !productsError && list.length === 0 && (
            <p className="rounded-2xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
              Aucun produit trouvé. Essayez une autre recherche.
            </p>
          )}
          {!productsLoading &&
            !productsError &&
            list.map((p) => (
              <ProductCard key={p.id} product={p} locked={pendingApproval || submitting} />
            ))}
        </div>
        <aside className="flex h-fit max-h-[calc(100dvh-1rem)] min-h-0 flex-col overflow-hidden rounded-[1.75rem] border border-primary/10 bg-card shadow-lg lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)]">
          <h2 className="flex shrink-0 items-center gap-2 px-4 pt-4 pb-2 text-2xl font-semibold sm:px-6">
            <ShoppingBag className="h-5 w-5 text-accent" /> Panier
          </h2>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
            {cart.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Votre panier est vide.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {cart.map((l) => {
                  const p = products.find((x) => x.id === l.productId);
                  if (!p)
                    return (
                      <li
                        key={`${l.productId}:${l.option ?? "standard"}`}
                        className="flex items-center justify-between gap-2 text-sm text-destructive"
                      >
                        Produit indisponible × {l.qty}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pendingApproval || submitting}
                          onClick={() => removeFromCart(l.productId, l.option)}
                        >
                          Retirer
                        </Button>
                      </li>
                    );
                  return (
                    <li
                      key={`${l.productId}:${l.option ?? "standard"}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-b pb-3 text-sm"
                    >
                      <span className="flex-1">{p.name}</span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={pendingApproval || submitting}
                          aria-label="Retirer"
                          onClick={() => removeFromCart(p.id, l.option)}
                          className="rounded-full border p-1"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-4 text-center">{l.qty}</span>
                        <button
                          disabled={pendingApproval || submitting}
                          aria-label="Ajouter"
                          onClick={() => addToCart(p.id, l.option)}
                          className="rounded-full border p-1"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      {(p.category === "cafes" || (l.option && l.option !== "standard")) && (
                        <label className="mt-2 block w-full text-xs text-muted-foreground">
                          Arôme / personnalisation
                          <select
                            disabled={pendingApproval || submitting}
                            aria-label={`Option pour ${p.name}`}
                            className="mt-1 w-full rounded-lg border bg-background px-2 py-2 text-xs"
                            value={l.option ?? "standard"}
                            onChange={(e) =>
                              changeCartOption(
                                p.id,
                                l.option ?? "standard",
                                e.target.value as DrinkOption,
                              )
                            }
                          >
                            <option value="standard">Sans arôme · +0 DT</option>
                            {l.option &&
                              l.option !== "standard" &&
                              !selectedFlavor(coffeeFlavors, p, l.option) && (
                                <option value={l.option} disabled>
                                  Arôme indisponible
                                </option>
                              )}
                            {flavorsForProduct(coffeeFlavors, p).map((f) => (
                              <option key={f.id} value={flavorKey(f.id)}>
                                {f.name} · +{formatPrice(f.price)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!user && (
              <label className="mt-4 block text-sm font-medium">
                Votre nom complet
                <Input
                  className="mt-1"
                  placeholder="Ex. Amine"
                  disabled={
                    pendingApproval || submitting || accessBusy || presence?.status === "pending"
                  }
                  value={guestName}
                  maxLength={100}
                  onChange={(e) => setGuestName(e.target.value)}
                  required
                />
              </label>
            )}
            {paired ? (
              <div className="mt-4 rounded-xl border border-primary/20 p-3 text-sm">
                <p className="font-medium">
                  Table {tables.find((t) => t.id === selectedTable)?.number ?? selectedTable} —
                  autorisée
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pendingApproval || submitting}
                  onClick={() => {
                    setPaired(false);
                    setSelectedTable("");
                    resetPresence();
                  }}
                >
                  Changer de table
                </Button>
              </div>
            ) : (
              (!user || user.role === "client") && (
                <div className="mt-4 space-y-3 rounded-xl border p-3 text-sm">
                  <label className="block font-medium">
                    Votre table
                    <select
                      aria-label="Votre table"
                      className="mt-1 w-full rounded-lg border bg-background p-2"
                      value={selectedTable}
                      disabled={accessBusy || pendingApproval}
                      onChange={(e) => {
                        setSelectedTable(e.target.value);
                        resetPresence();
                      }}
                    >
                      <option value="">Sélectionner une table</option>
                      {tables
                        .filter(
                          (t) =>
                            (t.status === "libre" || t.status === "occupee") &&
                            t.cleanliness === "propre",
                        )
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            Table {t.number} · {t.zone}
                            {t.status === "occupee" ? " (occupée — accord requis)" : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Le serveur ou le gérant confirme votre présence, sans ressaisir votre adresse.
                  </p>
                  {user?.role === "client" ? (
                    <Button
                      className="w-full"
                      variant="outline"
                      disabled={
                        !selectedTable ||
                        accessBusy ||
                        ["pending", "refused", "expired"].includes(presence?.status ?? "")
                      }
                      onClick={() =>
                        void (presence?.status === "approved"
                          ? authorizeAccess("client")
                          : requestPresence())
                      }
                    >
                      {presence?.status === "approved" ? "Activer ma table" : "Demander l’accès"}
                    </Button>
                  ) : (
                    <>
                      <label className="block font-medium">
                        Votre e-mail
                        <Input
                          type="email"
                          autoComplete="email"
                          aria-invalid={!!guestEmail && !/^\S+@\S+\.\S+$/.test(guestEmail.trim())}
                          aria-describedby={
                            guestEmail && !/^\S+@\S+\.\S+$/.test(guestEmail.trim())
                              ? "guest-menu-email-error"
                              : undefined
                          }
                          value={guestEmail}
                          maxLength={255}
                          disabled={accessBusy}
                          onChange={(e) => {
                            setGuestEmail(e.target.value);
                            resetPresence();
                          }}
                          placeholder="vous@exemple.com"
                        />
                        {guestEmail && !/^\S+@\S+\.\S+$/.test(guestEmail.trim()) && (
                          <FieldFeedback
                            id="guest-menu-email-error"
                            message="Veuillez saisir une adresse email valide."
                          />
                        )}
                      </label>
                      <Button
                        className="w-full"
                        variant="outline"
                        disabled={
                          !selectedTable ||
                          !/^\S+@\S+\.\S+$/.test(guestEmail.trim()) ||
                          accessBusy ||
                          guestName.trim().length < 2 ||
                          ["pending", "refused", "expired"].includes(presence?.status ?? "")
                        }
                        onClick={() =>
                          void (presence?.status === "approved"
                            ? authorizeAccess("request")
                            : requestPresence())
                        }
                      >
                        {codeSent
                          ? "Renvoyer le code"
                          : presence?.status === "approved"
                            ? "Recevoir le code par e-mail"
                            : "Demander un code par e-mail"}
                      </Button>
                      {codeSent && (
                        <>
                          <label className="block font-medium">
                            Code e-mail (6 chiffres)
                            <Input
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={emailCode}
                              disabled={accessBusy}
                              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ""))}
                            />
                          </label>
                          <Button
                            className="w-full"
                            disabled={emailCode.length !== 6 || accessBusy}
                            onClick={() => void authorizeAccess("verify")}
                          >
                            Vérifier mon e-mail
                          </Button>
                        </>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Vous avez déjà un compte ?{" "}
                        <Link to="/connexion" className="underline font-semibold">
                          Connectez-vous
                        </Link>
                        .
                      </p>
                    </>
                  )}
                  {presence?.status === "pending" && (
                    <p role="status">
                      Demande envoyée. Le serveur ou le gérant doit confirmer votre présence.
                    </p>
                  )}
                  {presence?.status === "approved" && !paired && (
                    <p role="status">Présence confirmée.</p>
                  )}
                  {(presence?.status === "refused" || presence?.status === "expired") && (
                    <div>
                      <p role="status">
                        Demande {presence.status === "refused" ? "refusée" : "expirée"}.
                      </p>
                      <Button variant="ghost" onClick={resetPresence}>
                        Nouvelle demande
                      </Button>
                    </div>
                  )}
                  {accessError && <FeedbackAlert message={accessError} />}
                </div>
              )
            )}
            {!user && (
              <p className="mt-3 text-xs text-muted-foreground">
                Commande sans compte disponible. Conservez votre code de suivi.
              </p>
            )}
            {approval && (
              <div className="mt-3">
                <ApprovalStatusCard row={approval} />
              </div>
            )}
            {myApprovals.error && <FeedbackAlert message={myApprovals.error} />}
            {lastOrder && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"
              >
                <p className="font-semibold">Commande {lastOrder} confirmée</p>
                {guestTracking ? (
                  <>
                    <p className="mt-2 text-xs">
                      Code privé :{" "}
                      <strong className="rounded bg-white px-2 py-1 font-mono text-base tracking-widest text-primary">
                        {guestTracking.trackingToken}
                      </strong>
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      onClick={() =>
                        navigator.clipboard.writeText(
                          `Nom : ${guestTracking.guestName}\nRéférence : ${guestTracking.reference}\nCode : ${guestTracking.trackingToken}`,
                        )
                      }
                    >
                      Copier mon code
                    </Button>
                    <Link
                      to="/suivi"
                      className="mt-2 flex items-center gap-1 font-semibold text-primary underline"
                    >
                      Suivre sans compte <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </>
                ) : (
                  <Link
                    to="/client"
                    className="mt-1 inline-block font-semibold text-primary underline"
                  >
                    Suivre ma commande →
                  </Link>
                )}
              </div>
            )}
            {coffeeFlavorsError && (
              <p role="status" className="text-xs">
                {coffeeFlavorsError}
              </p>
            )}
            {invalidOption && (
              <FeedbackAlert message="Un produit ou arôme n’est plus disponible : modifiez votre panier avant de commander." />
            )}
          </div>
          <div className="shrink-0 border-t bg-card px-4 pb-4 pt-3 sm:px-6">
            <div className="flex justify-between font-semibold">
              <span>Total</span>
              <span>{formatPrice(total)}</span>
            </div>
            <Button
              className="mt-2 w-full"
              disabled={
                invalidOption ||
                pendingApproval ||
                !paired ||
                !cart.length ||
                !selectedTable ||
                (!user && guestName.trim().length < 2) ||
                submitting ||
                (!!user && user.role !== "client")
              }
              onClick={() => void checkout()}
            >
              {submitting ? "Enregistrement…" : "Commander"}
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

import { FeedbackAlert } from "@/components/shared/FeedbackAlert";
import { MyApprovalList } from "@/components/shared/OrderApprovals";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationFocus,
} from "@/lib/notification-navigation";
import { ConsumptionNotice } from "@/components/shared/NotificationBell";
import { PaymentChoice } from "@/components/shared/PaymentChoice";
import { ReceiptButton } from "@/components/shared/ReceiptButton";
import { CustomerMessages } from "@/components/shared/CustomerMessages";
import { createFileRoute } from "@tanstack/react-router";
import { Coffee, CheckCircle2, Clock3, Gift, Coins } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle, RoleGuard, StatusPill } from "@/components/shared/RoleGuard";
import { formatPrice, useStore } from "@/lib/store";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type OrderRecord, type ReservationRecord, type LoyaltySummary } from "@/services/api";
import { orderStatusLabels, reservationStatusLabels } from "@/data/mock";

export const Route = createFileRoute("/client")({
  head: () => ({
    meta: [
      { title: "Espace client — SmartCafé" },
      { name: "description", content: "Vos réservations, commandes et points fidélité SmartCafé." },
    ],
  }),
  component: () => (
    <RoleGuard role="client">
      <ClientSpaceForAccount />
    </RoleGuard>
  ),
});

function ClientSpaceForAccount() {
  const { user } = useStore();
  // Never reuse an account's pending responses when another user logs in.
  return <ClientSpace key={user?.id ?? "anonymous"} />;
}

function ClientSpace() {
  const { user } = useStore();
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [claimName, setClaimName] = useState("");
  const [claimCode, setClaimCode] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [tabRestored, setTabRestored] = useState(false);
  useEffect(() => {
    const previous = window.sessionStorage.getItem("smartcafe.client.tab");
    if (
      previous &&
      [
        "overview",
        "reservations",
        "commandes",
        "fidelite",
        "reclamations",
        "paiements",
        "profil",
      ].includes(previous)
    )
      setActiveTab(previous);
    else if (previous === "notifications") setActiveTab("reservations");
    setTabRestored(true);
  }, []);
  useEffect(() => {
    if (tabRestored) window.sessionStorage.setItem("smartcafe.client.tab", activeTab);
  }, [activeTab, tabRestored]);
  const target = useNotificationFocus("/client", setActiveTab);
  const [periods, setPeriods] = useState<Awaited<ReturnType<typeof api.consumptionStatus>>>([]);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<number | null>(null);

  const reloadLoyalty = useCallback(async () => {
    try {
      setLoyalty(await api.getMyLoyalty());
      setLoyaltyError(null);
    } catch (reason) {
      setLoyaltyError(reason instanceof Error ? reason.message : "Fidélité indisponible");
    }
  }, []);

  async function redeemReward(rewardId: number, name: string) {
    if (
      !window.confirm(`Échanger vos points contre « ${name} » ? Cette action débite votre solde.`)
    )
      return;
    setRedeemingId(rewardId);
    try {
      await api.redeemReward(rewardId);
      await reloadLoyalty();
      toast.success(
        "Récompense utilisée ! Présentez la confirmation au personnel pour la récupérer au café.",
      );
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Échange impossible");
    } finally {
      setRedeemingId(null);
    }
  }

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [myReservations, myOrders] = await Promise.all([
        api.getMyReservations(),
        api.getMyOrders(),
      ]);
      setReservations(myReservations);
      void api
        .consumptionStatus()
        .then(setPeriods)
        .catch(() => {});
      setOrders(myOrders);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger votre espace.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // La fidélité est chargée indépendamment des réservations/commandes :
  // une erreur dans un autre module ne doit pas masquer le solde réel.
  useEffect(() => {
    void reloadLoyalty();
  }, [reloadLoyalty]);

  useEffect(() => {
    const onFocus = () => {
      if (!document.hidden) void reloadLoyalty();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [reloadLoyalty]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useLiveUpdates(async () => {
    await Promise.all([reload(true), reloadLoyalty()]);
  });

  async function cancelReservation(id: number) {
    try {
      const updated = await api.cancelMyReservation(id);
      setReservations((items) => items.map((item) => (item.id === id ? updated : item)));
    } catch {
      setError("Cette réservation ne peut pas être annulée.");
    }
  }

  async function claimGuestReservation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (claiming) return;
    setClaiming(true);
    try {
      await api.claimReservation({ visitorName: claimName.trim(), code: claimCode.trim() });
      toast.success("Réservation associée à votre compte.");
      setClaimName("");
      setClaimCode("");
      await reload(true);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Rattachement impossible");
    } finally {
      setClaiming(false);
    }
  }

  if (loading)
    return (
      <div className="mx-auto max-w-5xl px-4 py-24 text-center">Chargement de votre espace…</div>
    );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageTitle title="Mon espace Client" subtitle="Vos données personnelles SmartCafé." />
      {target?.resource === "reservation" &&
        target.id &&
        !reservations.some((r) => String(r.id) === target.id) && (
          <p role="status">Cette réservation n’est plus disponible.</p>
        )}
      {target?.resource === "order" &&
        target.id &&
        !orders.some((o) => String(o.id) === target.id) && (
          <p role="status">Cette commande n’est plus disponible.</p>
        )}
      {error && <FeedbackAlert message={error} onClose={() => setError(null)} />}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex h-auto flex-wrap justify-start gap-2">
          <TabsTrigger value="overview">Tableau de bord</TabsTrigger>
          <TabsTrigger value="reservations">Réservations</TabsTrigger>
          <TabsTrigger value="commandes">Commandes</TabsTrigger>
          <TabsTrigger value="fidelite">Fidélité</TabsTrigger>
          <TabsTrigger value="reclamations">Mes réclamations</TabsTrigger>
          <TabsTrigger value="paiements">Paiements</TabsTrigger>
          <TabsTrigger value="profil">Mon profil</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            {
              tab: "reservations",
              label: "Réservations actives",
              value: reservations.filter((r) => ["en_attente", "confirmee"].includes(r.status))
                .length,
            },
            { tab: "commandes", label: "Commandes", value: orders.length },
            { tab: "fidelite", label: "Points de fidélité", value: loyalty?.points ?? "—" },
          ].map((item) => (
            <button
              type="button"
              key={item.tab}
              className="rounded-xl border bg-card p-5 text-left"
              onClick={() => setActiveTab(item.tab)}
            >
              <span className="block text-sm text-muted-foreground">{item.label}</span>
              <strong className="text-2xl">{item.value}</strong>
            </button>
          ))}
        </TabsContent>
        <TabsContent value="reclamations" className="mt-5">
          <CustomerMessages reservations={reservations} orders={orders} />
        </TabsContent>
        <TabsContent value="profil" className="mt-5 rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Mon profil</h2>
          <p>{user?.name}</p>
          <p>{user?.email}</p>
        </TabsContent>
        <TabsContent value="reservations" className="mt-4 space-y-3">
          {reservations.filter((r) => ["en_attente", "confirmee"].includes(r.status)).length ===
            0 && (
            <div className="rounded-2xl border bg-card p-5 shadow-soft">
              <p className="font-medium">Aucune réservation liée à votre compte pour le moment.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Si vous avez réservé sans être connecté, associez-la ci-dessous avec votre nom
                complet et votre code privé.
              </p>
            </div>
          )}
          <details className="rounded-2xl border bg-card p-4 shadow-soft">
            <summary className="cursor-pointer text-sm font-semibold">
              J’ai déjà réservé sans compte
            </summary>
            <form
              onSubmit={(event) => void claimGuestReservation(event)}
              className="mt-4 space-y-3"
            >
              <h3 className="font-semibold">Retrouver une réservation effectuée en visiteur</h3>
              <p className="text-sm text-muted-foreground">
                Indiquez votre nom complet et le code privé remis après la réservation.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="claim-name">Nom complet</Label>
                  <Input
                    id="claim-name"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Nom indiqué à la réservation"
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="claim-code">Code privé</Label>
                  <Input
                    id="claim-code"
                    required
                    maxLength={10}
                    autoComplete="off"
                    className="font-mono uppercase tracking-widest"
                    placeholder="Ex. K7M4P9R2TX"
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                  />
                </div>
              </div>
              <Button disabled={claiming} type="submit">
                {claiming ? "Vérification…" : "Retrouver ma réservation"}
              </Button>
            </form>
          </details>
          {reservations
            .filter((r) => ["en_attente", "confirmee"].includes(r.status))
            .map((r) => {
              return (
                <div
                  key={r.id}
                  {...resourceAttributes("reservation", r.id)}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-soft"
                >
                  <div>
                    <p className="font-semibold">{formatDateTime(r.startsAt)}</p>
                    <p className="text-sm text-muted-foreground">
                      Table {r.tableId} · {r.partySize} pers. · {r.reference}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      status={r.status}
                      label={reservationStatusLabels[r.status] ?? r.status}
                    />
                    {["en_attente", "confirmee"].includes(r.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void cancelReservation(r.id)}
                      >
                        Annuler
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          <details
            className="rounded-lg border bg-card p-4"
            open={
              (target?.resource === "reservation" &&
                reservations.some(
                  (r) =>
                    String(r.id) === target.id && !["en_attente", "confirmee"].includes(r.status),
                )) ||
              undefined
            }
          >
            <summary className="font-semibold cursor-pointer">Historique des réservations</summary>
            {reservations
              .filter((r) => !["en_attente", "confirmee"].includes(r.status))
              .map((r) => (
                <article
                  key={r.id}
                  {...resourceAttributes("reservation", r.id)}
                  className="mt-2 rounded-md border p-3"
                >
                  <strong>{r.reference}</strong>
                  <p>
                    {formatDateTime(r.startsAt)} · {reservationStatusLabels[r.status]}
                  </p>
                </article>
              ))}
          </details>
        </TabsContent>
        <TabsContent value="commandes" className="mt-4 space-y-3">
          <MyApprovalList />
          {periods.map((p) => (
            <div key={p.tableId} {...resourceAttributes("consumption", p.tableId)}>
              <ConsumptionNotice item={p} />
              {p.state !== "ok" && (
                <a href="/menu" className="text-sm underline">
                  Effectuer une nouvelle commande
                </a>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-4">
            <div>
              <p className="font-semibold">Suivi de vos commandes</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void reload(true)}>
              Actualiser maintenant
            </Button>
          </div>
          {orders.filter(
            (o) =>
              !(
                o.status === "annulee" ||
                (["servie", "payee"].includes(o.status) &&
                  ["paye", "rembourse"].includes(o.paymentStatus))
              ),
          ).length === 0 && (
            <p className="rounded-2xl border bg-card p-6 text-muted-foreground">
              Aucune commande en cours. Profitez de votre café !
            </p>
          )}
          {orders
            .filter(
              (o) =>
                !(
                  o.status === "annulee" ||
                  (["servie", "payee"].includes(o.status) &&
                    ["paye", "rembourse"].includes(o.paymentStatus))
                ),
            )
            .map((order) => {
              const stages = [
                { status: "en_attente", label: "Reçue" },
                { status: "acceptee", label: "Acceptée" },
                { status: "en_preparation", label: "Préparation" },
                { status: "prete", label: "Prête" },
                { status: "servie", label: "Servie par le serveur" },
              ];
              const stageIndex = [
                "en_attente",
                "acceptee",
                "en_preparation",
                "prete",
                "servie",
                "payee",
              ].indexOf(order.status);
              const tpe = order.paymentRequest;
              const cancelled = order.status === "annulee";
              return (
                <article
                  key={order.id}
                  {...resourceAttributes("order", order.id)}
                  className="overflow-hidden rounded-[2rem] border border-primary/10 bg-card shadow-soft"
                >
                  <div className="bg-gradient-to-br from-[#211710] via-[#2a1c15] to-[#18120f] px-5 py-8 text-center text-white sm:px-8">
                    <Coffee className="mx-auto mb-4 h-12 w-12 text-[#d6a477]" aria-hidden="true" />
                    <h3 className="font-serif text-2xl font-semibold sm:text-3xl">
                      {cancelled
                        ? "Commande annulée"
                        : order.status === "payee"
                          ? "Merci pour votre visite !"
                          : stageIndex === 0
                            ? "Votre commande est reçue"
                            : stageIndex === 1
                              ? "Votre café est en préparation"
                              : stageIndex === 2
                                ? "Votre café est prêt !"
                                : "Votre commande a été servie par le serveur"}
                    </h3>
                    <p className="mt-2 text-sm text-[#d8c9bf]">
                      {cancelled
                        ? "Cette commande a été annulée."
                        : stageIndex === 1
                          ? "Notre barista s'en occupe avec soin…"
                          : stageIndex === 2
                            ? "Votre commande peut être récupérée ou servie."
                            : stageIndex >= 3
                              ? "Votre serveur vous a remis votre commande. Bonne dégustation !"
                              : "Nous préparons votre commande prochainement."}
                    </p>
                    {!cancelled && (
                      <div
                        className="mx-auto mt-7 max-w-xl"
                        aria-label={`Avancement : ${orderStatusLabels[order.status] ?? order.status}`}
                      >
                        <div className="grid grid-cols-4 gap-1" role="list">
                          {stages.map((stage, i) => (
                            <div key={stage.status} role="listitem" className="min-w-0">
                              <div
                                className={`h-2 rounded-full transition-all duration-500 ${i <= stageIndex ? "bg-[#dfac7b]" : "bg-white/20"}`}
                              />
                              <p
                                className={`mt-2 text-[10px] font-semibold uppercase tracking-wider sm:text-xs ${i <= stageIndex ? "text-[#dfac7b]" : "text-white/50"}`}
                              >
                                {stage.label}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-3 py-2 font-semibold">
                        {order.reference}
                      </span>
                      <span className="rounded-full bg-[#ead4b6] px-3 py-2 font-medium text-[#613614]">
                        {orderStatusLabels[order.status] ?? order.status}
                      </span>
                      <span className="rounded-full border border-white/20 px-3 py-2">
                        Paiement :{" "}
                        {order.paymentStatus === "paye" || order.status === "payee"
                          ? "payé"
                          : order.paymentStatus === "partiel"
                            ? "partiellement payé"
                            : order.paymentStatus === "rembourse"
                              ? "remboursé"
                              : "non payé"}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-sm sm:px-8">
                    <div>
                      <p className="font-semibold">Votre commande</p>
                      <p className="text-muted-foreground">
                        {order.items
                          .map((item) => `${item.quantity}× ${item.productName}`)
                          .join(", ") || "Détails indisponibles"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatPrice(order.total)}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        {stageIndex >= 3 ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock3 className="h-3.5 w-3.5" />
                        )}
                      </p>
                    </div>
                  </div>
                  {order.status === "servie" &&
                    ["non_paye", "partiel"].includes(order.paymentStatus) && (
                      <PaymentChoice
                        key={order.id}
                        total={Number(order.total)}
                        paid={Number(order.paidAmount ?? 0)}
                        pending={tpe ?? null}
                        onRequest={async (method, tip) => {
                          const req = await api.requestTpePayment(order.id, method, tip);
                          setOrders((previous) =>
                            previous.map((o) =>
                              o.id === order.id
                                ? {
                                    ...o,
                                    paymentRequest: {
                                      status: req.status,
                                      method: req.method,
                                      totalAmount: Number(req.totalAmount),
                                      reference: req.reference,
                                    },
                                  }
                                : o,
                            ),
                          );
                        }}
                      />
                    )}
                </article>
              );
            })}
        </TabsContent>
        <TabsContent value="paiements" className="mt-5">
          <h2 className="text-xl font-semibold">Historique des paiements</h2>
          {orders.filter((o) => o.paymentStatus !== "non_paye").length === 0 && (
            <p>Aucun paiement enregistré.</p>
          )}
          {orders
            .filter((o) => o.paymentStatus !== "non_paye")
            .map((o) => (
              <div
                key={o.id}
                {...resourceAttributes("order", o.id)}
                className="my-2 flex flex-wrap items-center gap-4 rounded-lg border p-3"
              >
                <span>
                  {o.reference} · {formatPrice(o.total)} · {o.paymentStatus.replaceAll("_", " ")}
                </span>
                <ReceiptButton orderId={o.id} />
              </div>
            ))}
        </TabsContent>
        <TabsContent value="fidelite" className="mt-6 space-y-5">
          <div className="rounded-[2rem] bg-[#49301f] p-7 text-white shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#f0d6bf]">
              <span className="flex items-center gap-2">
                <Coins className="h-5 w-5" /> Mes points SmartCafé
              </span>
              <Button variant="secondary" size="sm" onClick={() => void reloadLoyalty()}>
                Actualiser mes points
              </Button>
            </div>
            <p className="mt-4 text-5xl font-semibold tabular-nums">
              {loyalty?.points ?? "—"} <span className="text-base font-normal">points</span>
            </p>

            {user?.email && (
              <p className="mt-2 text-xs text-[#e4c8b1]">Compte fidélité : {user.email}</p>
            )}
          </div>
          {loyaltyError && (
            <FeedbackAlert message={loyaltyError} onClose={() => setLoyaltyError(null)}>
              <Button variant="outline" size="sm" onClick={() => void reloadLoyalty()}>
                Réessayer
              </Button>
            </FeedbackAlert>
          )}
          <section className="rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Historique des points</h2>
            {loyalty && (
              <>
                <p>
                  Gagnés :{" "}
                  {loyalty.transactions
                    .filter((t) => t.pointsDelta > 0)
                    .reduce((n, t) => n + t.pointsDelta, 0)}{" "}
                  · Utilisés / débités :{" "}
                  {loyalty.transactions
                    .filter((t) => t.pointsDelta < 0)
                    .reduce((n, t) => n - t.pointsDelta, 0)}
                </p>
                {loyalty.transactions.map((t) => (
                  <div key={t.id} className="flex justify-between gap-2 border-b py-2 text-sm">
                    <span>
                      {t.reason} · {formatDateTime(t.createdAt)}
                    </span>
                    <strong>
                      {t.pointsDelta > 0 ? "+" : ""}
                      {t.pointsDelta}
                    </strong>
                  </div>
                ))}
              </>
            )}
          </section>
          <section aria-label="Récompenses disponibles">
            <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold">
              <Gift className="h-5 w-5" /> Récompenses disponibles
            </h2>
            {!loyaltyError && loyalty?.rewards.length === 0 && (
              <p className="rounded-xl border bg-card p-5 text-muted-foreground">
                Le gérant n'a pas encore créé de récompenses.
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {loyalty?.rewards.map((reward) => (
                <div
                  key={reward.id}
                  className="rounded-2xl border border-primary/10 bg-card p-5 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{reward.name}</h3>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      {reward.pointsCost} pts
                    </span>
                  </div>
                  <p className="mt-2 min-h-10 text-sm text-muted-foreground">
                    {reward.description}
                  </p>
                  <Button
                    size="sm"
                    className="mt-4 w-full"
                    disabled={
                      redeemingId !== null || !loyalty || loyalty.points < reward.pointsCost
                    }
                    onClick={() => void redeemReward(reward.id, reward.name)}
                  >
                    {redeemingId === reward.id
                      ? "Échange en cours…"
                      : loyalty && loyalty.points < reward.pointsCost
                        ? "Points insuffisants"
                        : "Échanger mes points"}
                  </Button>
                </div>
              ))}
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}

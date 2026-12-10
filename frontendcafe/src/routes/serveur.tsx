import { StaffFinance } from "@/components/shared/StaffFinance";
import { StaffOrderHistory } from "@/components/shared/StaffOrderHistory";
import { TablePresenceRequests } from "@/components/shared/TablePresenceRequests";
import { ServerApprovals } from "@/components/shared/OrderApprovals";
import { MyApprovalList } from "@/components/shared/OrderApprovals";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationFocus,
} from "@/lib/notification-navigation";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  RefreshCw,
  Armchair,
  Wallet,
  UtensilsCrossed,
  ClipboardCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RoleGuard, StatusPill } from "@/components/shared/RoleGuard";
import { ReceiptButton } from "@/components/shared/ReceiptButton";
import { reviewPayment, parseMoney, tipCents, samePaymentSnapshot } from "@/lib/payment-money";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type OrderRecord } from "@/services/api";
import { useStore, formatPrice } from "@/lib/store";
import { orderStatusLabels, tableStatusLabels } from "@/data/mock";

export const Route = createFileRoute("/serveur")({
  head: () => ({ meta: [{ title: "Service en salle — SmartCafé" }] }),
  component: () => (
    <RoleGuard role="serveur">
      <ServiceDashboard />
    </RoleGuard>
  ),
});

const finished = (o: OrderRecord) =>
  o.status === "annulee" ||
  ((o.status === "servie" || o.status === "payee") &&
    (o.paymentStatus === "paye" || o.paymentStatus === "rembourse"));
const badgeColor: Record<string, string> = {
  en_attente: "bg-stone-100 text-stone-700",
  en_preparation: "bg-amber-100 text-amber-900",
  prete: "bg-emerald-100 text-emerald-900",
  servie: "bg-blue-100 text-blue-900",
};

function ServiceDashboard() {
  const { tables, reservations, setTables, reloadReservations } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pendingTpe, setPendingTpe] = useState<
    Awaited<ReturnType<typeof api.getPendingTpePayments>>
  >([]);
  const [tpeRefs, setTpeRefs] = useState<Record<number, string>>({});
  const [cashReceived, setCashReceived] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [paymentBusy, setPaymentBusy] = useState<number | null>(null);
  const paymentLock = useRef(false);
  const [history, setHistory] = useState(false);
  const [finance, setFinance] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState<OrderRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentCash, setPaymentCash] = useState("");
  const [requestKey, setRequestKey] = useState("");

  const [tip, setTip] = useState("0");
  const [method, setMethod] = useState<"especes" | "carte_sur_place">("especes");
  const newKey = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
  const [paymentConfirm, setPaymentConfirm] = useState(false);
  const [view, setView] = useState<"commandes" | "tables" | "reservations">("commandes");
  const target = useNotificationFocus("/serveur", (tab) =>
    setView(tab === "tables" ? "tables" : tab === "reservations" ? "reservations" : "commandes"),
  );
  useEffect(() => {
    if (target?.resource === "order" || target?.resource === "payment") {
      const order = orders.find((o) => String(o.id) === target.id);
      if (order) setHistory(finished(order));
    }
  }, [target, orders]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, pending] = await Promise.all([
        api.getOrders(),
        api.getPendingTpePayments().catch(() => []),
        reloadReservations(),
      ]);
      setOrders(list);
      setPendingTpe(pending);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Chargement des commandes impossible");
    }
  }, [reloadReservations]);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  useLiveUpdates(refresh);

  async function serve(order: OrderRecord) {
    if (busy !== null || order.status !== "prete") return;
    setBusy(order.id);
    try {
      await api.updateOrderStatus(order.id, "servie");
      toast.success("Commande servie");
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Transition impossible");
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  function openPayment(order: OrderRecord) {
    const remaining = Math.max(
      0,
      Math.round((Number(order.total) - Number(order.paidAmount ?? 0)) * 100) / 100,
    );
    setTip("0");
    setMethod("especes");
    setRequestKey(newKey());
    setPaymentOrder(order);
    setPaymentAmount(remaining.toFixed(2));
    setPaymentCash("");
    setPaymentConfirm(false);
  }

  // Never confirm a payment against an obsolete copy from before a live update.
  useEffect(() => {
    if (!paymentOrder || paymentBusy !== null) return;
    const current = orders.find((o) => o.id === paymentOrder.id);
    if (!current || !samePaymentSnapshot(paymentOrder, current)) {
      setPaymentConfirm(false);
      setPaymentOrder(null);
      toast.info("La commande a changé. Vérifiez le solde avant un nouvel encaissement.");
    }
  }, [orders, paymentOrder, paymentBusy]);

  async function payment() {
    const order = paymentOrder;
    if (!order || paymentBusy !== null || paymentLock.current) return;
    const current = orders.find((o) => o.id === order.id);
    if (!current || !samePaymentSnapshot(order, current)) {
      setPaymentOrder(null);
      setPaymentConfirm(false);
      toast.info("Solde modifié : ouvrez de nouveau le paiement.");
      return;
    }
    const remaining = Math.max(
      0,
      Math.round((Number(order.total) - Number(order.paidAmount ?? 0)) * 100) / 100,
    );
    const amounts = reviewPayment(
      paymentAmount,
      tip,
      paymentCash,
      Math.round(remaining * 100),
      method === "carte_sur_place",
    );
    if (!amounts) {
      toast.error("Vérifiez le montant reçu (pourboire inclus) et le pourboire.");
      return;
    }
    if (!paymentConfirm) {
      setPaymentConfirm(true);
      return;
    }
    paymentLock.current = true;
    setPaymentBusy(order.id);
    try {
      await api.recordOrderPayment(
        order.id,
        method,
        amounts.principal / 100,
        requestKey,
        amounts.tip / 100,
        method === "especes" ? amounts.received / 100 : undefined,
      );
      toast.success("Paiement enregistré");
      setPaymentOrder(null);
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Encaissement impossible");
      await refresh();
    } finally {
      paymentLock.current = false;
      setPaymentBusy(null);
    }
  }

  async function changeTable(
    id: number,
    operation: "arrival" | "departure" | "startCleaning" | "finishCleaning",
  ) {
    try {
      const updated =
        operation === "departure"
          ? await api.checkoutTable(id)
          : operation === "arrival"
            ? await api.updateTableOperationalStatus(id, "occupee")
            : await api.updateTableCleanliness(
                id,
                operation === "startCleaning" ? "nettoyage_en_cours" : "propre",
              );
      setTables((all) =>
        all.map((table) =>
          table.id === String(id)
            ? { ...table, status: updated.status, cleanliness: updated.cleanliness }
            : table,
        ),
      );
      toast.success("Table mise à jour");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Mise à jour de la table impossible");
    }
  }

  const activeOrders = useMemo(() => orders.filter((o) => !finished(o)), [orders]);
  const displayed = history
    ? orders.filter(finished)
    : orders.filter((o) => !finished(o) || !o.staffArchived);
  const waiting = activeOrders.filter((o) => o.status === "en_attente").length;
  const ready = activeOrders.filter((o) => o.status === "prete").length;
  const unpaid = activeOrders.filter((o) =>
    ["non_paye", "partiel"].includes(o.paymentStatus),
  ).length;

  return (
    <main className="min-h-screen bg-[#f8f4ed] pb-16 text-[#342519]">
      <div className="mx-auto max-w-7xl px-4 pt-8 md:px-8">
        <header className="relative mb-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#261911] to-[#60412c] p-7 text-white shadow-xl md:p-9">
          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em] text-[#e7b889]">
                <UtensilsCrossed className="h-4 w-4" /> SMARTCAFÉ · SERVICE EN SALLE
              </p>
              <h1 className="font-serif text-4xl font-semibold md:text-5xl">
                Le service, en un coup d'œil.
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void refresh()}>
                <RefreshCw className="mr-2 h-4 w-4" /> Actualiser
              </Button>
            </div>
          </div>
        </header>

        <section
          aria-label="Indicateurs du service"
          className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {[
            { label: "À préparer", value: waiting, icon: Clock3, color: "text-amber-700" },
            {
              label: "Prêtes à servir",
              value: ready,
              icon: CheckCircle2,
              color: "text-emerald-700",
            },
            { label: "Paiements à régler", value: unpaid, icon: Wallet, color: "text-rose-700" },
            {
              label: "Tables occupées",
              value: tables.filter((t) => t.status === "occupee").length,
              icon: Armchair,
              color: "text-blue-700",
            },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-[1.4rem] border border-[#e9dfd2] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[#806d5c]">
                <item.icon className={`h-5 w-5 ${item.color}`} />
                {item.label}
              </div>
              <p className="mt-2 text-3xl font-bold tabular-nums">{item.value}</p>
            </article>
          ))}
        </section>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#ede4d9] p-1">
            <button
              type="button"
              onClick={() => setView("commandes")}
              className={`rounded-lg px-5 py-2 text-sm font-semibold ${view === "commandes" ? "bg-white shadow" : "text-[#806d5c]"}`}
            >
              Commandes
            </button>
            <button
              type="button"
              onClick={() => setView("tables")}
              className={`rounded-lg px-5 py-2 text-sm font-semibold ${view === "tables" ? "bg-white shadow" : "text-[#806d5c]"}`}
            >
              Tables
            </button>
            <button
              type="button"
              onClick={() => setView("reservations")}
              className={`rounded-lg px-5 py-2 text-sm font-semibold ${view === "reservations" ? "bg-white shadow" : "text-[#806d5c]"}`}
            >
              Réservations
            </button>
          </div>
          {target?.id &&
            ["order", "payment"].includes(target.resource ?? "") &&
            !orders.some((o) => String(o.id) === target.id) && (
              <p role="status">Cette commande n’est plus disponible.</p>
            )}
          {view === "commandes" && (
            <Button variant="outline" onClick={() => setHistory((value) => !value)}>
              {history ? "Voir le service actif" : "Historique des commandes"}
            </Button>
          )}
        </div>

        <div className="mb-4">
          <Button variant="outline" onClick={() => setFinance((v) => !v)}>
            {finance ? "Fermer mes encaissements" : "Mes encaissements"}
          </Button>
          {finance && <StaffFinance />}
        </div>
        {view === "commandes" && (
          <>
            <ServerApprovals />
            <StaffOrderHistory onChange={refresh} />
          </>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800"
          >
            {error}
          </div>
        )}
        {pendingTpe.length > 0 && (
          <section
            aria-label="Paiements en attente de confirmation"
            className="mb-6 space-y-3 rounded-[1.5rem] border border-amber-300 bg-amber-50/70 p-5"
          >
            <h2 className="font-serif text-xl font-semibold text-amber-950">
              Paiements TPE / Espèces à confirmer ({pendingTpe.length})
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {pendingTpe.map((p) => {
                const due = Math.round(Number(p.totalAmount) * 100);
                const received = parseMoney(cashReceived[p.id] ?? "");
                const cashValid = p.method !== "CASH" || (received !== null && received >= due);
                return (
                  <article
                    key={p.id}
                    {...resourceAttributes("payment", p.orderId)}
                    className="rounded-xl border bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <strong>
                        {p.orderReference} · Table {p.tableNumber}
                      </strong>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {p.method === "CARD_TPE" ? "Carte TPE" : "Espèces"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm">
                      Commande : {formatPrice(Number(p.initialAmount))} · Pourboire :{" "}
                      {formatPrice(Number(p.tipAmount))} ·{" "}
                      <strong>Total : {formatPrice(Number(p.totalAmount))}</strong>
                    </p>
                    {p.method === "CASH" && (
                      <div className="mt-2 space-y-1">
                        <label className="block text-sm">
                          Montant reçu (DT)
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={cashReceived[p.id] ?? ""}
                            onChange={(e) =>
                              setCashReceived((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border px-3 py-1.5"
                            disabled={paymentBusy !== null}
                          />
                        </label>
                        <p className="text-sm">
                          {cashValid
                            ? "Monnaie à rendre : " + formatPrice(((received ?? 0) - due) / 100)
                            : "Montant reçu insuffisant ou invalide."}
                        </p>
                      </div>
                    )}
                    {p.method === "CARD_TPE" && (
                      <input
                        type="text"
                        placeholder="Réf. ticket TPE (optionnel)"
                        value={tpeRefs[p.id] ?? ""}
                        onChange={(e) =>
                          setTpeRefs((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="mt-2 w-full rounded-lg border px-3 py-1.5 text-sm"
                      />
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={paymentBusy !== null || !cashValid}
                        onClick={async () => {
                          if (!cashValid || paymentBusy !== null || paymentLock.current) return;
                          paymentLock.current = true;
                          setPaymentBusy(p.orderId);
                          try {
                            await api.confirmTpePayment(
                              p.id,
                              tpeRefs[p.id],
                              p.method === "CASH" ? (received ?? 0) / 100 : undefined,
                            );
                            toast.success("Paiement confirmé");
                            await refresh();
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : "Confirmation impossible");
                            await refresh();
                          } finally {
                            paymentLock.current = false;
                            setPaymentBusy(null);
                          }
                        }}
                      >
                        Confirmer le paiement
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={paymentBusy !== null}
                        onClick={async () => {
                          if (paymentLock.current) return;
                          paymentLock.current = true;
                          setPaymentBusy(p.orderId);
                          try {
                            await api.failTpePayment(p.id, "FAILED");
                            toast.message("Paiement marqué refusé");
                            await refresh();
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : "Action impossible");
                          } finally {
                            paymentLock.current = false;
                            setPaymentBusy(null);
                          }
                        }}
                      >
                        Paiement refusé
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {view === "commandes" && (
          <section
            aria-label={history ? "Historique des commandes" : "Commandes du service"}
            className="space-y-4"
          >
            <MyApprovalList />
            {displayed.length === 0 && (
              <div className="rounded-[1.6rem] border border-dashed border-[#dac9b7] bg-white p-10 text-center">
                <p className="font-serif text-2xl">
                  {history ? "Aucune commande terminée" : "Le service est à jour"}
                </p>
              </div>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {displayed.map((order) => (
                <article
                  key={order.id}
                  {...resourceAttributes("order", order.id)}
                  className="rounded-[1.5rem] border border-[#e9dfd2] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-[#a27b59]">
                        Commande {order.reference}
                      </p>
                      <h2 className="mt-1 font-serif text-2xl">Table {order.tableId}</h2>
                      {order.guestName && (
                        <p className="text-sm font-medium text-[#715643]">{order.guestName}</p>
                      )}
                      <p className="mt-1 text-xs text-[#8e806f]">
                        {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${badgeColor[order.status] ?? "bg-stone-100 text-stone-700"}`}
                    >
                      {orderStatusLabels[order.status]}
                    </span>
                  </div>
                  <div className="my-4 space-y-2 border-y border-[#f0e7dd] py-4">
                    {order.items.map((line, i) => (
                      <div
                        key={`${line.productId}-${i}`}
                        className="flex justify-between gap-3 text-sm"
                      >
                        <span>{line.productName}</span>
                        <strong>× {line.quantity}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xl font-semibold tabular-nums">
                        {formatPrice(Number(order.total))}
                      </p>
                      <p className="text-xs text-[#826e5d]">
                        {order.paymentStatus === "paye"
                          ? "Payée"
                          : order.paymentStatus === "partiel"
                            ? "Partiellement payée"
                            : order.paymentStatus === "rembourse"
                              ? "Remboursée"
                              : "Non payée"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ReceiptButton orderId={order.id} />
                      {!history && order.status === "prete" && (
                        <Button disabled={busy !== null} onClick={() => void serve(order)}>
                          <ClipboardCheck className="mr-2 h-4 w-4" />{" "}
                          {busy === order.id ? "Enregistrement…" : "Marquer servie"}
                        </Button>
                      )}
                      {!history &&
                        order.status !== "annulee" &&
                        ["non_paye", "partiel"].includes(order.paymentStatus) && (
                          <Button
                            variant="outline"
                            disabled={paymentBusy !== null}
                            onClick={() => openPayment(order)}
                          >
                            {paymentBusy === order.id ? "Encaissement…" : "Encaisser"}
                          </Button>
                        )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {view === "reservations" && (
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Réservations confirmées</h2>
            {target?.resource === "reservation" &&
              target.id &&
              !reservations.some((r) => r.id === target.id) && (
                <p role="status">Cette réservation n’est plus disponible.</p>
              )}
            {reservations
              .filter((r) => r.status === "confirmee")
              .map((r) => (
                <article
                  key={r.id}
                  {...resourceAttributes("reservation", r.id)}
                  className="rounded-lg border bg-card p-4"
                >
                  <strong>
                    {r.clientName} · Table{" "}
                    {tables.find((t) => t.id === r.tableId)?.number ?? r.tableId}
                  </strong>
                  <p>
                    {r.date} à {r.time} · {r.people} personnes
                  </p>
                </article>
              ))}
          </section>
        )}
        {view === "tables" && <TablePresenceRequests />}
        {view === "tables" && (
          <section aria-label="Plan des tables" className="space-y-5">
            {["Terrasse", "Salle", "Salon"].map((zone) => (
              <div key={zone}>
                <h2 className="mb-3 font-serif text-2xl">{zone}</h2>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                  {tables
                    .filter((t) => t.zone.toLowerCase() === zone.toLowerCase())
                    .map((t) => (
                      <article
                        key={t.id}
                        {...resourceAttributes("table", t.id)}
                        className="rounded-2xl border border-[#e8ddcf] bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="font-serif text-2xl">T{t.number}</strong>
                          <Armchair className="h-5 w-5 text-[#a67e55]" />
                        </div>
                        <p className="mb-3 text-xs text-[#817062]">
                          {t.seats} places · {t.zone}
                        </p>
                        <StatusPill status={t.status} label={tableStatusLabels[t.status]} />
                        <p className="mt-2 text-xs text-[#817062]">
                          {t.cleanliness === "a_nettoyer"
                            ? "À nettoyer"
                            : t.cleanliness === "nettoyage_en_cours"
                              ? "Nettoyage en cours"
                              : "Propre"}
                        </p>
                        <div className="mt-3 grid gap-2">
                          {t.status === "libre" && t.cleanliness === "propre" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void changeTable(Number(t.id), "arrival")}
                            >
                              Installer
                            </Button>
                          )}
                          {t.status === "occupee" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void changeTable(Number(t.id), "departure")}
                              >
                                Départ · À nettoyer
                              </Button>
                            </>
                          )}
                          {t.cleanliness === "a_nettoyer" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void changeTable(Number(t.id), "startCleaning")}
                            >
                              Commencer nettoyage
                            </Button>
                          )}
                          {t.cleanliness === "nettoyage_en_cours" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void changeTable(Number(t.id), "finishCleaning")}
                            >
                              Terminer nettoyage
                            </Button>
                          )}
                        </div>
                      </article>
                    ))}
                </div>
              </div>
            ))}
          </section>
        )}
        <Dialog
          open={!!paymentOrder}
          onOpenChange={(open) => {
            if (!open && paymentBusy === null) setPaymentOrder(null);
          }}
        >
          <DialogContent
            className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl border-[#e5d1bd] bg-[#fffaf5] p-0"
            onEscapeKeyDown={(e) => {
              if (paymentBusy !== null) e.preventDefault();
            }}
            onInteractOutside={(e) => {
              if (paymentBusy !== null) e.preventDefault();
            }}
          >
            <DialogHeader className="shrink-0 border-b px-4 pb-3 pt-4 pr-10 text-left sm:px-6 sm:pr-12">
              <DialogTitle className="font-serif text-xl sm:text-2xl">
                Encaisser la commande
              </DialogTitle>
              <DialogDescription>
                Vérifiez que le client a réellement remis le montant avant de confirmer.
              </DialogDescription>
            </DialogHeader>
            {paymentOrder && (
              <>
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
                  <div className="rounded-2xl bg-[#f2e7dc] p-4">
                    <p className="text-sm text-[#7c604e]">{paymentOrder.reference}</p>
                    <p className="mt-2 text-sm">Total : {formatPrice(paymentOrder.total)}</p>
                    <p className="text-sm">
                      Déjà encaissé : {formatPrice(Number(paymentOrder.paidAmount ?? 0))}
                    </p>
                    <p className="mt-2 text-2xl font-semibold">
                      Reste :{" "}
                      {formatPrice(
                        Math.max(0, paymentOrder.total - Number(paymentOrder.paidAmount ?? 0)),
                      )}
                    </p>
                  </div>
                  <label className="block text-sm font-semibold">
                    Montant de consommation à encaisser (DT) — hors pourboire
                    <Input
                      inputMode="decimal"
                      type="text"
                      value={paymentAmount}
                      onChange={(e) => {
                        setPaymentAmount(e.target.value);
                        setPaymentConfirm(false);
                      }}
                      className="mt-2 h-14 w-full rounded-xl border bg-white px-4 py-3 text-lg md:text-lg"
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Mode de paiement{" "}
                    <select
                      className="mt-2 h-14 w-full rounded-xl border bg-white px-4 py-3 text-lg md:text-lg"
                      value={method}
                      onChange={(e) => {
                        setMethod(e.target.value as typeof method);
                        setPaymentConfirm(false);
                      }}
                    >
                      <option value="especes">Espèces</option>
                      <option value="carte_sur_place">
                        Carte · transaction déjà acceptée au terminal
                      </option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold">
                    Pourboire choisi par le client (DT)
                    <Input
                      inputMode="decimal"
                      type="text"
                      className="mt-2 h-14 w-full rounded-xl border bg-white px-4 py-3 text-lg md:text-lg"
                      value={tip}
                      onChange={(e) => {
                        setTip(e.target.value);
                        setPaymentConfirm(false);
                      }}
                    />
                  </label>
                  {method === "especes" && (
                    <label className="block text-sm font-semibold">
                      Espèces réellement remises (DT)
                      <Input
                        inputMode="decimal"
                        type="text"
                        value={paymentCash}
                        onChange={(e) => {
                          setPaymentCash(e.target.value);
                          setPaymentConfirm(false);
                        }}
                        className="mt-1 w-full rounded-xl border bg-white"
                      />
                    </label>
                  )}
                  {(() => {
                    const remaining = Math.max(
                      0,
                      Math.round(
                        (paymentOrder.total - Number(paymentOrder.paidAmount ?? 0)) * 100,
                      ) / 100,
                    );
                    const principal = parseMoney(paymentAmount);
                    const gratuity = principal === null ? null : tipCents(tip, principal);
                    const amounts = reviewPayment(
                      paymentAmount,
                      tip,
                      paymentCash,
                      Math.round(remaining * 100),
                      method === "carte_sur_place",
                    );
                    return (
                      <div
                        className="space-y-2 rounded-2xl border bg-white p-4 text-sm"
                        aria-live="polite"
                      >
                        {!amounts && (
                          <p role="alert" className="text-destructive">
                            Vérifiez les montants saisis.
                          </p>
                        )}
                        <div className="flex justify-between">
                          <span>Montant comptabilisé</span>
                          <strong>{formatPrice((amounts?.principal ?? 0) / 100)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Encore à payer après encaissement</span>
                          <strong>
                            {formatPrice(amounts ? amounts.remaining / 100 : remaining)}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Total restant avec pourboire</span>
                          <strong>
                            {gratuity === null ? "—" : formatPrice(remaining + gratuity / 100)}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Pourboire</span>
                          <strong>{gratuity === null ? "—" : formatPrice(gratuity / 100)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            {method === "carte_sur_place"
                              ? "Montant à passer au TPE"
                              : "Total encaissé avec pourboire"}
                          </span>
                          <strong>{amounts ? formatPrice(amounts.total / 100) : "—"}</strong>
                        </div>
                        {method === "especes" && (
                          <div className="flex justify-between text-emerald-800">
                            <span>Monnaie à rendre au client</span>
                            <strong>{amounts ? formatPrice(amounts.change / 100) : "—"}</strong>
                          </div>
                        )}
                        {paymentConfirm && amounts && (
                          <p className="rounded-lg bg-amber-50 p-3 font-medium text-amber-900">
                            Confirmez la réception de {formatPrice(amounts.total / 100)}.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="shrink-0 space-y-2 border-t bg-[#fffaf5] p-3 sm:px-6">
                  <p className="flex justify-between font-semibold">
                    <span>Total à encaisser</span>
                    <span>
                      {(() => {
                        const a = parseMoney(paymentAmount);
                        const t = a === null ? null : tipCents(tip, a);
                        return a === null || t === null ? "—" : formatPrice((a + t) / 100);
                      })()}
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <Button
                      variant="outline"
                      disabled={paymentBusy !== null}
                      onClick={() => setPaymentOrder(null)}
                    >
                      Annuler
                    </Button>
                    {paymentConfirm && (
                      <Button
                        variant="outline"
                        className="w-full py-6"
                        disabled={paymentBusy !== null}
                        onClick={() => setPaymentConfirm(false)}
                      >
                        Modifier
                      </Button>
                    )}
                    <Button
                      className="w-full rounded-xl py-6 text-base"
                      disabled={
                        paymentBusy !== null ||
                        !reviewPayment(
                          paymentAmount,
                          tip,
                          paymentCash,
                          Math.max(
                            0,
                            Math.round(
                              (paymentOrder.total - Number(paymentOrder.paidAmount ?? 0)) * 100,
                            ),
                          ),
                          method === "carte_sur_place",
                        )
                      }
                      onClick={() => void payment()}
                    >
                      {paymentBusy !== null
                        ? "Enregistrement…"
                        : paymentConfirm
                          ? "Valider le paiement reçu"
                          : "Vérifier le paiement"}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}

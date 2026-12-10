import { FeedbackAlert } from "@/components/shared/FeedbackAlert";
import { formatDateTime } from "@/lib/notification-navigation";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { useNotificationFocus, resourceAttributes } from "@/lib/notification-navigation";
import { toast } from "sonner";
import { ConsumptionNotice } from "@/components/shared/NotificationBell";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Coffee, ClipboardCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PaymentChoice } from "@/components/shared/PaymentChoice";
import { accountHome } from "@/lib/role-routing";
import { PageTitle } from "@/components/shared/RoleGuard";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { api, type GuestOrderStatus, type GuestOrderTracking } from "@/services/api";
import { formatPrice, useStore } from "@/lib/store";

export const Route = createFileRoute("/suivi")({ component: SuiviRoute });
function SuiviRoute() {
  const { role, authLoading } = useStore();
  if (authLoading) return null;
  if (role) return <Navigate to={accountHome(role)} replace />;
  return <SuiviVisiteur />;
}
const steps = [
  { key: "en_attente", label: "Reçue" },
  { key: "acceptee", label: "Acceptée" },
  { key: "en_preparation", label: "Préparation" },
  { key: "prete", label: "Prête" },
  { key: "servie", label: "Servie par le serveur" },
];
function SuiviVisiteur() {
  const guestTracking = useGuestNotifications();
  const { trackOrder } = guestTracking;
  const [receipts, setReceipts] = useState<Awaited<ReturnType<typeof api.guestReceipts>>>([]);
  const [receiptError, setReceiptError] = useState("");
  const [trackingToken, setTrackingToken] = useState("");
  const [guestName, setGuestName] = useState("");
  const [order, setOrder] = useState<GuestOrderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const trackingRequest = useRef(0);
  const lastStatus = useRef<string | null>(null);
  useNotificationFocus("/suivi", (tab) => {
    if (guestTracking.order) {
      setTrackingToken(guestTracking.order.trackingToken);
      setGuestName(guestTracking.order.guestName);
      if (guestTracking.orderStatus) setOrder(guestTracking.orderStatus);
    }
  });
  useEffect(() => {
    if (guestTracking.order) {
      setTrackingToken(guestTracking.order.trackingToken);
      setGuestName(guestTracking.order.guestName);
    }
  }, [guestTracking.order]);
  const load = useCallback(
    async (silent = false) => {
      if (guestName.trim().length < 2 || !trackingToken.trim()) return;
      const attempt = ++trackingRequest.current;
      if (!silent) setLoading(true);
      try {
        const result = await api.trackGuestOrder({
          trackingToken: trackingToken.trim().toUpperCase(),
          guestName: guestName.trim(),
        });
        if (attempt !== trackingRequest.current) return;
        const signature = `${result.reference}:${result.status}:${result.paymentStatus}:${result.consumption?.state ?? ""}:${result.consumption?.dueAt ?? ""}`;
        if (lastStatus.current && lastStatus.current !== signature)
          toast.info(
            result.consumption?.state === "expired"
              ? "Nouvelle consommation nécessaire"
              : result.consumption?.state === "reminder"
                ? "Rappel de consommation"
                : `Commande : ${result.status.replaceAll("_", " ")} · Paiement : ${result.paymentStatus.replaceAll("_", " ")}`,
          );
        lastStatus.current = signature;
        setOrder(result);
        trackOrder({
          guestName: guestName.trim(),
          trackingToken: trackingToken.trim().toUpperCase(),
        });
        setError("");
      } catch (reason) {
        if (attempt === trackingRequest.current) {
          setError(reason instanceof Error ? reason.message : "Suivi indisponible");
          setOrder(null);
        }
      } finally {
        if (attempt === trackingRequest.current) setLoading(false);
      }
    },
    [trackingToken, guestName, trackOrder],
  );
  useEffect(() => {
    if (
      guestName.trim().length < 2 ||
      !(
        /^[a-f0-9]{64}$/i.test(trackingToken.trim()) ||
        /^[A-HJ-NP-Z2-9]{10}$/.test(trackingToken.trim().toUpperCase())
      )
    )
      return;
    void load(true);
  }, [trackingToken, guestName, load]);
  useEffect(() => {
    if (
      guestTracking.orderStatus &&
      guestTracking.order?.guestName === guestName.trim() &&
      guestTracking.order.trackingToken === trackingToken.trim().toUpperCase()
    )
      setOrder(guestTracking.orderStatus);
  }, [
    guestTracking.orderStatus,
    guestTracking.order?.guestName,
    guestTracking.order?.trackingToken,
    guestName,
    trackingToken,
  ]);
  useEffect(() => {
    if (
      guestTracking.managed &&
      guestTracking.order?.trackingToken === trackingToken.trim().toUpperCase() &&
      guestTracking.order.guestName === guestName.trim()
    )
      setReceipts(guestTracking.orderReceipts);
  }, [
    guestTracking.orderReceipts,
    guestTracking.order,
    guestTracking.managed,
    guestName,
    trackingToken,
  ]);
  const orderPaymentStatus = order?.paymentStatus;
  useEffect(() => {
    if (guestTracking.managed) return;
    let active = true;
    setReceipts([]);
    setReceiptError("");
    if (orderPaymentStatus && orderPaymentStatus !== "non_paye")
      void api
        .guestReceipts({
          guestName: guestName.trim(),
          trackingToken: trackingToken.trim().toUpperCase(),
        })
        .then((rows) => {
          if (active) setReceipts(rows);
        })
        .catch(() => {
          if (active) setReceiptError("Reçus temporairement indisponibles.");
        });
    return () => {
      active = false;
    };
  }, [
    order?.reference,
    orderPaymentStatus,
    order?.paidAmount,
    guestName,
    trackingToken,
    guestTracking.managed,
  ]);
  useLiveUpdates(
    () => load(true),
    !!order &&
      (!guestTracking.managed ||
        guestTracking.order?.guestName !== guestName.trim() ||
        guestTracking.order.trackingToken !== trackingToken.trim().toUpperCase()),
    order ? { kind: "order", name: guestName.trim(), code: trackingToken.trim() } : undefined,
  );
  const finished =
    order &&
    (order.status === "annulee" ||
      (["servie", "payee"].includes(order.status) &&
        ["paye", "rembourse"].includes(order.paymentStatus)));
  const currentStage = order
    ? order.status === "payee"
      ? 4
      : steps.findIndex((s) => s.key === order.status)
    : -1;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageTitle title="Suivre ma commande" />
      <form
        className="grid gap-3 rounded-[1.75rem] border bg-card p-5 shadow-soft sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <label className="text-sm font-medium">
          Nom complet
          <Input
            className="mt-2"
            placeholder="Nom indiqué lors de la commande"
            required
            minLength={2}
            value={guestName}
            maxLength={100}
            onChange={(e) => {
              trackingRequest.current++;
              setLoading(false);
              setOrder(null);
              setGuestName(e.target.value);
            }}
          />
        </label>
        <label className="text-sm font-medium">
          Code privé
          <Input
            className="mt-2 font-mono uppercase tracking-widest"
            placeholder="Ex. K7M4P9R2TX"
            required
            value={trackingToken}
            maxLength={64}
            autoComplete="off"
            onChange={(e) => {
              trackingRequest.current++;
              setLoading(false);
              setOrder(null);
              setTrackingToken(e.target.value.toUpperCase());
            }}
          />
        </label>
        <Button type="submit" disabled={loading} className="self-end sm:col-span-2">
          <RefreshCw className="mr-2 h-4 w-4" />
          {loading ? "Recherche…" : "Actualiser"}
        </Button>
      </form>
      {error && <FeedbackAlert message={error} onClose={() => setError("")} />}
      {order && (
        <article
          {...resourceAttributes("guest-order", order.reference)}
          className="mt-8 overflow-hidden rounded-[2rem] border bg-card shadow-lg"
        >
          <div className="bg-[#39261b] px-5 py-12 text-center text-white">
            <Coffee className="mx-auto mb-4 h-12 w-12 text-[#e8b98a]" />
            <h2 className="font-serif text-3xl font-semibold sm:text-4xl">
              {order.status === "annulee"
                ? "Commande annulée"
                : order.status === "en_attente"
                  ? "Commande bien reçue !"
                  : order.status === "acceptee"
                    ? "Commande acceptée"
                    : order.status === "en_preparation"
                      ? "Votre café est en préparation"
                      : order.status === "prete"
                        ? "Votre commande est prête !"
                        : "Votre café a été servi"}
            </h2>
            {order.status !== "annulee" && (
              <div className="mx-auto mt-9 grid max-w-xl grid-cols-5 gap-2">
                {steps.map((s, i) => (
                  <div key={s.key}>
                    <div
                      className={`h-2 rounded-full ${i <= currentStage ? "bg-[#e5b182]" : "bg-white/20"}`}
                    />
                    <div
                      className={`mt-3 text-[10px] font-semibold uppercase tracking-wide sm:text-xs ${i <= currentStage ? "text-[#e8bb93]" : "text-white/50"}`}
                    >
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="rounded-full bg-white/10 px-3 py-2">{order.reference}</span>
              <span className="rounded-full bg-[#e5b182] px-3 py-2 font-semibold text-[#24160f]">
                {order.status.replaceAll("_", " ")}
              </span>
              <span className="rounded-full border border-white/30 px-3 py-2">
                Paiement : {order.paymentStatus.replaceAll("_", " ")}
              </span>
            </div>
          </div>
          <div className="space-y-3 p-6">
            {order.consumption && <ConsumptionNotice item={order.consumption} />}
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold">
                <ClipboardCheck className="h-4 w-4" /> Votre commande
              </h3>
              <strong>{formatPrice(order.total)}</strong>
            </div>
            {order.items.map((item, index) => (
              <div
                key={`${item.productName}-${index}`}
                className="flex justify-between border-b py-2 text-sm"
              >
                <span>
                  {item.quantity} × {item.productName}
                </span>
                <span>{formatPrice(item.unitPrice * item.quantity)}</span>
              </div>
            ))}
            {order.status === "servie" && ["non_paye", "partiel"].includes(order.paymentStatus) && (
              <PaymentChoice
                key={order.reference}
                total={order.total}
                paid={order.paidAmount ?? 0}
                pending={order.paymentRequest ?? null}
                onRequest={async (method, tip) => {
                  const request = await api.requestGuestPayment(
                    {
                      guestName: guestName.trim(),
                      trackingToken: trackingToken.trim().toUpperCase(),
                    },
                    method,
                    tip,
                  );
                  setOrder((current) =>
                    current?.reference === order.reference
                      ? { ...current, paymentRequest: request }
                      : current,
                  );
                }}
              />
            )}
            {order.paymentStatus !== "non_paye" && (
              <section className="space-y-2">
                <h3 className="font-semibold">Reçus de paiement</h3>
                {receiptError && <FeedbackAlert message={receiptError} />}
                {receipts.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
                  >
                    <span>
                      {formatPrice(r.amount + r.tip)} · Pourboire : {formatPrice(r.tip)}
                      {r.recordedByName && (
                        <small className="block">Encaissement : {r.recordedByName}</small>
                      )}
                      {r.method && (
                        <small className="block">
                          {r.method} · {formatDateTime(r.createdAt)}
                        </small>
                      )}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void api
                          .downloadGuestReceipt(
                            {
                              guestName: guestName.trim(),
                              trackingToken: trackingToken.trim().toUpperCase(),
                            },
                            r.id,
                          )
                          .catch((e) => toast.error(e.message))
                      }
                    >
                      Télécharger le PDF
                    </Button>
                  </div>
                ))}
              </section>
            )}
            <Button asChild variant="outline">
              <Link to="/reclamations">Mes réclamations</Link>
            </Button>
            {order.consumption?.state === "expired" && (
              <Link to="/menu" className="block font-semibold underline">
                Effectuer une nouvelle commande
              </Link>
            )}
            {finished && (
              <div className="rounded-xl bg-secondary p-4 text-sm">
                Cette commande est terminée.{" "}
                <Link to="/menu" className="font-semibold text-primary underline">
                  Passer une nouvelle commande
                </Link>
              </div>
            )}
          </div>
        </article>
      )}
      {!order && !error && (
        <div className="mt-8 rounded-2xl border border-dashed bg-card/80 p-10 text-center text-muted-foreground">
          <Coffee className="mx-auto mb-3 h-8 w-8" /> Saisissez votre nom complet et votre code
          privé pour consulter la préparation.
        </div>
      )}
    </div>
  );
}

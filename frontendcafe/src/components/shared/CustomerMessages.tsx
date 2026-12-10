import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MessageCircle, Search, Send, Plus, Inbox } from "lucide-react";
import { FeedbackAlert, FieldFeedback } from "./FeedbackAlert";
import {
  api,
  type ComplaintRecord,
  type OrderRecord,
  type ReservationRecord,
  type GuestOrderTracking,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { useGuestNotifications } from "@/lib/guest-notifications";
import {
  formatDateTime,
  resourceAttributes,
  useNotificationNavigation,
} from "@/lib/notification-navigation";

type Booking = { reference: string; code: string };
const reasons = {
  SERVICE: "Qualité du service",
  PRODUCT: "Qualité des produits",
  BOOKING: "Problème de réservation",
  ORDER: "Problème de commande",
  PAYMENT: "Problème de paiement",
  WAIT: "Temps d’attente",
  CLEANLINESS: "Propreté",
  OTHER: "Autre",
};
export function CustomerMessages({
  manager = false,
  booking,
  guestOrder,
  reservations = [],
  orders = [],
}: {
  manager?: boolean;
  booking?: Booking;
  guestOrder?: GuestOrderTracking;
  reservations?: ReservationRecord[];
  orders?: OrderRecord[];
}) {
  const [search, setSearch] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const guest = useGuestNotifications();
  const { selection } = useNotificationNavigation();
  const reference = booking?.reference,
    code = booking?.code;
  const orderName = guestOrder?.guestName,
    orderCode = guestOrder?.trackingToken;
  const seq = useRef(0);
  const managedBooking =
    !!booking && guest.booking?.reference === reference && guest.booking?.code === code;
  const managedOrder =
    !!guestOrder &&
    guest.order?.guestName === orderName &&
    guest.order?.trackingToken === orderCode;
  const managed = managedBooking || managedOrder;
  const guestScope = Boolean(booking || guestOrder);
  const managedRefresh = useRef(guest.refreshBooking);
  managedRefresh.current = managedBooking ? guest.refreshBooking : guest.refreshOrder;
  useEffect(() => {
    if (managed) {
      setComplaints(managedBooking ? guest.bookingComplaints : guest.orderComplaints);
      setLoading(false);
    }
  }, [managed, managedBooking, guest.bookingComplaints, guest.orderComplaints]);
  const refresh = useCallback(async () => {
    const current = ++seq.current;
    try {
      if (managed) {
        await managedRefresh.current();
        setError("");
        return;
      }
      const rows =
        reference && code
          ? await api.guestComplaints(reference, code)
          : orderName && orderCode
            ? await api.guestOrderComplaints({ guestName: orderName, trackingToken: orderCode })
            : await api.listComplaints(manager);
      if (current !== seq.current) return;
      setComplaints(rows);
      setError("");
    } catch (e) {
      if (current === seq.current)
        setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      if (current === seq.current) setLoading(false);
    }
  }, [manager, reference, code, orderName, orderCode, managed]);
  useEffect(() => {
    const generation = seq;
    if (!managed) void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh, managed]);
  useLiveUpdates(
    refresh,
    !managed,
    booking
      ? { kind: "reservation", ...booking }
      : orderName && orderCode
        ? { kind: "order", name: orderName, code: orderCode }
        : undefined,
  );
  useEffect(() => {
    if (
      selection?.resource === "complaint" &&
      selection.id &&
      selection.path === (manager ? "/gerant" : guestScope ? selection.path : "/client")
    ) {
      setSelected(Number(selection.id));
      setSearch("");
      setCreate(false);
    }
  }, [selection, manager, guestScope, reference, orderName, orderCode]);
  async function submit(event: FormEvent<HTMLFormElement>, id?: number) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setSubmitError("");
    setFieldError("");
    try {
      if (id && !manager)
        await api.customerComplaintReply(id, String(data.get("response")), booking, guestOrder);
      else if (id) await api.replyComplaint(id, String(data.get("response")).trim());
      else {
        const description = String(data.get("description")).trim(),
          reason = String(data.get("reason") || "OTHER");
        if (description.length < 5) {
          setFieldError("Veuillez saisir au moins 5 caractères.");
          return;
        }
        if (booking)
          await api.sendGuestComplaint(booking.reference, booking.code, description, reason);
        else if (guestOrder) await api.sendGuestOrderComplaint(guestOrder, description, reason);
        else {
          const resource = String(data.get("resource") || "");
          const [type, value] = resource.split(":");
          await api.createComplaint(
            description,
            type === "reservation"
              ? { reservationId: Number(value), reason }
              : type === "order"
                ? { orderId: Number(value), reason }
                : { reason },
          );
        }
        setCreate(false);
      }
      form.reset();
      await refresh();
      toast.success(
        id ? "Votre réponse a été enregistrée." : "Votre réclamation a été envoyée avec succès.",
      );
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  const reasonLabel = (c: ComplaintRecord) => reasons[c.reason as keyof typeof reasons] ?? "Autre";
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase()
      .trim();
  const visible = complaints.filter((c) =>
    normalize(
      `${c.id} ${reasonLabel(c)} ${c.description} ${c.customerName ?? ""} ${(c.replies ?? []).map((r) => r.response).join(" ")} ${c.response ?? ""}`,
    ).includes(normalize(search)),
  );
  const current = visible.find((c) => c.id === selected) ?? visible[0];
  const canReply = current && (manager || ["OPEN", "IN_PROGRESS"].includes(current.status));
  const textareaClass =
    "mt-2 block min-h-24 w-full resize-y rounded-xl border border-[#ddccbc] bg-background p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <section
      className="space-y-5 rounded-2xl border border-[#e8d9cb] bg-card p-4 shadow-soft sm:p-6"
      aria-label="Réclamations"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Réclamations</h2>
          <p className="mt-1 text-sm text-muted-foreground">Retrouvez vos échanges et messages.</p>
        </div>
        {!manager && (
          <Button
            type="button"
            onClick={() => {
              setCreate((v) => !v);
              setSubmitError("");
              setFieldError("");
            }}
            variant={create ? "outline" : "default"}
          >
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {create ? "Fermer le formulaire" : "Nouvelle réclamation"}
          </Button>
        )}
      </header>
      {error && (
        <FeedbackAlert message={error} onClose={() => setError("")}>
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            Réessayer
          </Button>
        </FeedbackAlert>
      )}
      {submitError && <FeedbackAlert message={submitError} onClose={() => setSubmitError("")} />}
      {create && !manager && (
        <form
          className="grid gap-4 rounded-2xl border border-[#e8d9cb] bg-background p-4"
          onSubmit={(e) => void submit(e)}
          onInput={() => setSubmitError("")}
        >
          {!booking && !guestOrder && (
            <label className="text-sm font-medium">
              Réservation ou commande (facultatif)
              <select name="resource" className="mt-2 block w-full rounded-xl border bg-card p-3">
                <option value="">Réclamation générale</option>
                {reservations.map((r) => (
                  <option key={r.id} value={`reservation:${r.id}`}>
                    Réservation {r.reference}
                  </option>
                ))}
                {orders.map((o) => (
                  <option key={o.id} value={`order:${o.id}`}>
                    Commande {o.reference}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm font-medium">
            Motif
            <select
              name="reason"
              required
              className="mt-2 block w-full rounded-xl border bg-card p-3"
            >
              {Object.entries(reasons).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Description détaillée
            <textarea
              name="description"
              aria-invalid={!!fieldError}
              aria-describedby={fieldError ? "complaint-description-error" : undefined}
              onInvalid={() => setFieldError("Veuillez saisir au moins 5 caractères.")}
              onInput={() => setFieldError("")}
              required
              minLength={5}
              maxLength={2000}
              className={textareaClass}
              placeholder="Expliquez-nous ce qui s’est passé…"
            />
            {fieldError && <FieldFeedback id="complaint-description-error" message={fieldError} />}
          </label>
          <Button disabled={busy} type="submit">
            <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            {busy ? "Envoi…" : "Envoyer au gérant"}
          </Button>
        </form>
      )}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label="Rechercher une réclamation"
          placeholder="Rechercher par motif, numéro ou message"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {loading ? (
        <p role="status" className="py-6 text-center text-muted-foreground">
          Chargement…
        </p>
      ) : !visible.length ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <Inbox className="mx-auto mb-3 h-9 w-9 text-muted-foreground" aria-hidden="true" />
          <h3 className="text-lg font-semibold">
            {search ? "Aucun résultat" : "Aucune réclamation"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {search ? "Essayez une autre recherche." : "Les échanges apparaîtront ici."}
          </p>
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
          <div className="space-y-2" aria-label="Liste des réclamations">
            {visible.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelected(c.id);
                  setCreate(false);
                  setSubmitError("");
                }}
                aria-pressed={current?.id === c.id}
                className={`w-full min-w-0 rounded-xl border p-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${current?.id === c.id ? "border-[#c59d75] bg-[#f5e9da]" : "border-[#e8d9cb] bg-background hover:bg-secondary/50"}`}
              >
                <span className="text-xs font-medium text-muted-foreground">
                  Réclamation #{c.id}
                </span>
                <strong className="mt-1 block break-words">{reasonLabel(c)}</strong>
                <span className="mt-1 block truncate text-sm text-muted-foreground">
                  {c.description}
                </span>
                <time className="mt-2 block text-xs text-muted-foreground">
                  {formatDateTime(c.createdAt)}
                </time>
              </button>
            ))}
          </div>
          {current && (
            <article
              {...resourceAttributes("complaint", current.id)}
              className="min-w-0 space-y-4 rounded-2xl border border-[#e8d9cb] bg-background p-4 sm:p-5"
            >
              <header className="flex items-start gap-3 border-b border-[#e8d9cb] pb-4">
                <MessageCircle
                  className="mt-1 h-5 w-5 shrink-0 text-[#896345]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Réclamation #{current.id}</p>
                  <h3 className="text-xl font-semibold">{reasonLabel(current)}</h3>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(current.createdAt)}
                  </p>
                  {current.customerName && (
                    <p className="break-words text-sm">Client : {current.customerName}</p>
                  )}
                  {current.reservationId && (
                    <p className="text-xs">Réservation n°{current.reservationId}</p>
                  )}
                  {current.orderId && <p className="text-xs">Commande n°{current.orderId}</p>}
                </div>
              </header>
              <div className="space-y-3" aria-label="Conversation">
                <Message customer date={current.createdAt} body={current.description} />
                {current.replies?.length
                  ? current.replies.map((reply) => (
                      <Message
                        key={reply.id}
                        customer={reply.authorKind === "customer"}
                        date={reply.createdAt}
                        body={reply.response}
                      />
                    ))
                  : current.response && (
                      <Message
                        customer={false}
                        date={current.respondedAt}
                        body={current.response}
                      />
                    )}
              </div>
              {canReply ? (
                <form
                  key={current.id}
                  className="grid gap-3 border-t border-[#e8d9cb] pt-4"
                  onSubmit={(e) => void submit(e, current.id)}
                  onInput={() => setSubmitError("")}
                >
                  <label className="font-medium">
                    Votre réponse
                    <textarea
                      name="response"
                      required
                      maxLength={2000}
                      className={textareaClass}
                      placeholder="Écrivez votre message…"
                    />
                  </label>
                  <Button type="submit" disabled={busy}>
                    <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                    {busy ? "Envoi…" : "Envoyer la réponse"}
                  </Button>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Cette conversation est en lecture seule.
                </p>
              )}
            </article>
          )}
        </div>
      )}
    </section>
  );
}
function Message({
  customer,
  date,
  body,
}: {
  customer: boolean;
  date: string | null;
  body: string;
}) {
  return (
    <div className={`flex ${customer ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[95%] min-w-0 rounded-2xl px-4 py-3 sm:max-w-[88%] ${customer ? "rounded-tl-sm border border-[#e8d9cb] bg-card" : "rounded-tr-sm bg-[#493022] text-[#fff8ef]"}`}
      >
        <strong className="text-sm">{customer ? "Client" : "Gérant"}</strong>
        <p className="mt-1 whitespace-pre-wrap break-words text-base leading-relaxed [overflow-wrap:anywhere]">
          {body}
        </p>
        {date && (
          <p className={`mt-2 text-xs ${customer ? "text-muted-foreground" : "text-[#e8d5c5]"}`}>
            {formatDateTime(date)}
          </p>
        )}
      </div>
    </div>
  );
}

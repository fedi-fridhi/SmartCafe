import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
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
const statuses = {
  OPEN: "En attente",
  IN_PROGRESS: "En cours",
  RESOLVED: "Résolue",
  CLOSED: "Clôturée",
  REJECTED: "Rejetée",
};
const reasons={SERVICE:'Qualité du service',PRODUCT:'Qualité des produits',BOOKING:'Problème de réservation',ORDER:'Problème de commande',PAYMENT:'Problème de paiement',WAIT:'Temps d’attente',CLEANLINESS:'Propreté',OTHER:'Autre'};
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
  const [search,setSearch]=useState("");const [filter,setFilter]=useState("");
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
    if (!managed) void refresh();
    return () => {
      seq.current++;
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
      selection.path ===
        (manager ? "/gerant" : booking || guestOrder ? selection.path : "/client")
    ) {
      setSelected(Number(selection.id));
      setCreate(false);
    }
  }, [selection, manager, booking?.reference, orderName, orderCode]);
  async function submit(event: FormEvent<HTMLFormElement>, id?: number) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try {
      if (id && !manager) await api.customerComplaintReply(id,String(data.get("response")),booking,guestOrder);
      else if (id)
        await api.replyComplaint(
          id,
          String(data.get("status")),
          String(data.get("response") || "") || undefined,
        );
      else {
        const subject = String(data.get("subject")),
          description = String(data.get("description")), reason=String(data.get("reason")||"OTHER");
        if (booking)
          await api.sendGuestComplaint(booking.reference, booking.code, subject, description,reason);
        else if (guestOrder) await api.sendGuestOrderComplaint(guestOrder, subject, description,reason);
        else {
          const resource = String(data.get("resource") || "");
          const [type, value] = resource.split(":");
          await api.createComplaint(
            subject,
            description,
            type === "reservation"
              ? { reservationId: Number(value),reason }
              : type === "order"
                ? { orderId: Number(value),reason }
                : {reason},
          );
        }
        setCreate(false);
      }
      form.reset();
      await refresh();
      toast.success("Enregistré");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }
  const current =
    complaints.find((c) => c.id === selected) ?? (selected === null ? complaints[0] : undefined);
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Réclamations">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Réclamations</h2>
        {!manager && (
          <Button onClick={() => setCreate((v) => !v)} variant={create ? "outline" : "default"}>
            {create ? "Fermer le formulaire" : "Nouvelle réclamation"}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}{" "}
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            Réessayer
          </Button>
        </p>
      )}
      {loading && <p>Chargement…</p>}
      {create && !manager && (
        <form className="grid gap-3 rounded-lg border p-4" onSubmit={(e) => void submit(e)}>
          {!booking && !guestOrder && (
            <label className="text-sm">
              Réservation ou commande
              <select
                name="resource"
                className="mt-1 block w-full rounded-md border bg-background p-2"
              >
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
          <label>Motif<select name="reason" className="block w-full rounded border bg-background p-2">{Object.entries(reasons).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <label>
            Sujet
            <Input name="subject" required minLength={3} maxLength={120} />
          </label>
          <label>
            Description
            <textarea
              className="block w-full rounded border p-2"
              name="description"
              required
              minLength={5}
              maxLength={2000}
            />
          </label>
          <Button disabled={busy}>Envoyer au gérant</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2"><Input aria-label="Rechercher une réclamation" placeholder="Rechercher" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filtrer par statut" className="rounded border bg-background p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tous les statuts</option>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="space-y-2" aria-label="Liste des réclamations">
          {!loading && !complaints.length && (
            <p className="text-sm text-muted-foreground">Aucune réclamation.</p>
          )}
          {complaints.filter(c=>(!filter||c.status===filter)&&`${c.subject} ${c.description} ${c.id}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelected(c.id);
                setCreate(false);
              }}
              className={`w-full rounded-md border p-3 text-left text-sm ${current?.id === c.id ? "bg-secondary" : "bg-background"}`}
              aria-pressed={current?.id === c.id}
            >
              <strong className="block">
                #{c.id} · {c.subject}
              </strong>
              <span>{statuses[c.status as keyof typeof statuses] ?? c.status}</span>
            </button>
          ))}
        </div>
        {current ? (
          <article
            {...resourceAttributes("complaint", current.id)}
            className="space-y-3 rounded-lg border p-4"
          >
            <h3 className="font-semibold">
              #{current.id} · {current.subject}
            </h3>
            <p className="text-xs text-muted-foreground">
              {formatDateTime(current.createdAt)} ·{" "}
              {statuses[current.status as keyof typeof statuses] ?? current.status}
            </p>
            {current.customerName&&<p>Client : {current.customerName}</p>}
            {current.reservationId&&<p>Réservation n°{current.reservationId}</p>}{current.orderId&&<p>Commande n°{current.orderId}</p>}
            {current.reason&&<p>Motif : {reasons[current.reason as keyof typeof reasons]??current.reason}</p>}
            <p className="whitespace-pre-wrap break-words">{current.description}</p>
            {current.replies?.length
              ? current.replies.map((reply) => (
                  <div key={reply.id} className="rounded-md bg-secondary/60 p-3">
                    <strong>{reply.authorKind==="customer"?"Message du client":"Réponse du gérant"}</strong>
                    <p className="whitespace-pre-wrap break-words">{reply.response}</p>
                    <p className="text-xs">{formatDateTime(reply.createdAt)}</p>
                  </div>
                ))
              : current.response && (
                  <div className="rounded-md bg-secondary/60 p-3">
                    <strong>Réponse du gérant</strong>
                    <p className="whitespace-pre-wrap break-words">{current.response}</p>
                    {current.respondedAt && (
                      <p className="text-xs">{formatDateTime(current.respondedAt)}</p>
                    )}
                  </div>
                )}
            {!manager&&["OPEN","IN_PROGRESS"].includes(current.status)&&<form className="grid gap-2" onSubmit={e=>void submit(e,current.id)}><label>Votre réponse<textarea name="response" required maxLength={2000} className="block w-full rounded border p-2"/></label><Button disabled={busy}>Envoyer la réponse</Button></form>}
            {manager && (
              <form
                key={current.id + "-" + current.status + "-" + current.respondedAt}
                className="grid gap-3"
                onSubmit={(e) => void submit(e, current.id)}
              >
                <label>
                  Statut
                  <select
                    className="block w-full rounded-md border bg-background p-2"
                    name="status"
                    defaultValue={current.status}
                  >
                    {Object.entries(statuses).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Réponse
                  <textarea
                    name="response"
                    maxLength={2000}
                    className="block w-full rounded border p-2"
                  />
                </label>
                <Button disabled={busy}>Enregistrer</Button>
              </form>
            )}
          </article>
        ) : !loading && selected !== null ? (
          <p role="status">Cette réclamation n’est plus disponible.</p>
        ) : null}
      </div>
    </section>
  );
}

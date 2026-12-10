import { FeedbackAlert } from "@/components/shared/FeedbackAlert";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { CustomerMessages } from "@/components/shared/CustomerMessages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { useStore } from "@/lib/store";
import { api } from "@/services/api";
import { useNotificationFocus, useNotificationNavigation } from "@/lib/notification-navigation";
export const Route = createFileRoute("/reclamations")({ component: ComplaintsPage });
function ComplaintsPage() {
  const guest = useGuestNotifications();
  const { role, authLoading } = useStore();
  const [choice, setKind] = useState<"booking" | "order" | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const selection = useNotificationFocus("/reclamations");
  const { clear } = useNotificationNavigation();
  const booking = guest.booking;
  const order = guest.order;
  const kind =
    selection?.tab === "order"
      ? "order"
      : selection?.tab === "booking"
        ? "booking"
        : (choice ?? (order && !booking ? "order" : "booking"));
  const scope = kind;
  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    const code = String(data.get("code")).trim().toUpperCase();
    try {
      if (kind === "booking") {
        const reference = String(data.get("reference")).trim().toUpperCase();
        await api.findGuestReference(reference, code);
        guest.trackBooking({ reference, code });
      } else {
        const value = { guestName: String(data.get("name")).trim(), trackingToken: code };
        const found = await api.trackGuestOrder(value);
        guest.trackOrder({ ...value, reference: found.reference });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vérification impossible");
    } finally {
      setBusy(false);
    }
  }
  if (authLoading) return <p>Chargement…</p>;
  if (role)
    return (
      <div className="mx-auto max-w-xl p-8">
        <Link to="/client" className="underline">
          Ouvrir votre espace personnel
        </Link>
      </div>
    );
  return (
    <main className="mx-auto max-w-5xl space-y-5 p-5">
      <h1 className="text-2xl font-semibold">Mes réclamations</h1>
      <p className="text-sm">
        Consultez vos échanges avec le gérant, y compris après votre visite.
      </p>
      <div className="flex gap-2">
        <Button
          variant={kind === "booking" ? "default" : "outline"}
          onClick={() => {
            clear();
            setKind("booking");
          }}
        >
          Réservation
        </Button>
        <Button
          variant={kind === "order" ? "default" : "outline"}
          onClick={() => {
            clear();
            setKind("order");
          }}
        >
          Commande
        </Button>
      </div>
      {((kind === "booking" && !booking) || (kind === "order" && !order)) && (
        <form className="grid gap-3 rounded-lg border p-4" onSubmit={(e) => void verify(e)}>
          {kind === "booking" ? (
            <label>
              Référence de réservation
              <Input name="reference" required />
            </label>
          ) : (
            <label>
              Nom utilisé pour commander
              <Input name="name" required />
            </label>
          )}
          <label>
            Code privé
            <Input name="code" required autoComplete="off" />
          </label>
          {error && <FeedbackAlert message={error} onClose={() => setError("")} />}
          <Button disabled={busy}>Vérifier</Button>
        </form>
      )}
      {scope === "booking" && booking && (
        <CustomerMessages key={booking.reference} booking={booking} />
      )}{" "}
      {scope === "order" && order && (
        <CustomerMessages key={order.trackingToken} guestOrder={order} />
      )}{" "}
    </main>
  );
}

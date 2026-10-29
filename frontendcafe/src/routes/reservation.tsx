import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageTitle } from "@/components/shared/RoleGuard";
import { TableGrid } from "@/components/shared/TableGrid";
import { api } from "@/services/api";
import { timeSlots } from "@/data/mock";
import { useStore } from "@/lib/store";
import { notifyManagerOfReservation } from "@/services/web3forms";

export const Route = createFileRoute("/reservation")({
  head: () => ({
    meta: [
      { title: "Réserver une table — SmartCafé" },
      { name: "description", content: "Réservez votre table SmartCafé avant d'arriver : date, heure, nombre de personnes." },
      { property: "og:title", content: "Réserver une table — SmartCafé" },
      { property: "og:description", content: "Choisissez votre table avant d'arriver." },
    ],
  }),
  component: ReservationPage,
});

function ReservationPage() {
  const { tables, role } = useStore();
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [time, setTime] = useState("10:00");
  const [people, setPeople] = useState(2);
  const [tableId, setTableId] = useState<string>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [availableIds, setAvailableIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);

  const startsAt = useMemo(() => new Date(`${date}T${time}:00`).toISOString(), [date, time]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setTableId(undefined);
    api.getAvailability(startsAt, people)
      .then((available) => {
        if (active) setAvailableIds(new Set(available.map((table) => table.id)));
      })
      .catch(() => {
        if (active) setError("Impossible de charger les disponibilités.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [startsAt, people]);

  const view = tables.map((table) => ({
    ...table,
    status: table.status === "indisponible"
      ? "indisponible" as const
      : availableIds.has(Number(table.id))
        ? "libre" as const
        : "reservee" as const,
  }));
  const free = view.filter((table) => table.status === "libre").length;

  async function submit() {
    if (submitting || !tableId || !name || !email || !phone) return;
    setSubmitting(true);
    setError(null);
    try {
      const reservation = await api.createReservation({
        visitorName: role === "client" ? name : name,
        email,
        phone,
        startsAt,
        partySize: people,
        tableId: Number(tableId),
      });
      setReference(`${reservation.reference} · Table T${reservation.tableId}`);
      setTableId(undefined);
      const notification = await notifyManagerOfReservation(reservation);
      if (notification === "failed") {
        toast.warning("Réservation enregistrée, mais la notification du Gérant n’a pas pu être envoyée.");
      } else {
        toast.success(notification === "skipped"
          ? "Réservation enregistrée. Notification déjà traitée."
          : "Réservation enregistrée et notification envoyée au Gérant.");
      }
    } catch (reason) {
      setError(reason instanceof Error && reason.message.includes("409")
        ? "Cette table vient d’être réservée sur ce créneau."
        : "La réservation n’a pas pu être enregistrée.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageTitle title="Réserver une table" subtitle="Consultez les disponibilités selon la date, l'heure et la capacité." />
      {reference && <p role="status" className="mb-6 rounded-xl bg-success/15 p-4 font-semibold">Votre référence de réservation : {reference}</p>}
      <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4 rounded-2xl bg-card p-5 shadow-soft">
          <div><Label htmlFor="date">Date</Label><Input id="date" type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(event) => setDate(event.target.value)} /></div>
          <div><Label>Heure</Label><div className="mt-1 grid grid-cols-4 gap-2">{timeSlots.map((slot) => <Button key={slot} type="button" size="sm" variant={time === slot ? "default" : "outline"} onClick={() => setTime(slot)}>{slot}</Button>)}</div></div>
          <div><Label htmlFor="people">Nombre de personnes</Label><Input id="people" type="number" min={1} max={8} value={people} onChange={(event) => setPeople(Math.max(1, Math.min(8, +event.target.value)))} /></div>
          <div><Label htmlFor="name">Nom</Label><Input id="name" required value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div><Label htmlFor="email">E-mail</Label><Input id="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
          <div><Label htmlFor="phone">Téléphone</Label><Input id="phone" required placeholder="+216..." value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!tableId || submitting} onClick={submit}>{submitting ? "Enregistrement…" : tableId ? `Réserver la table` : "Choisissez une table"}</Button>
          {role !== "client" && <p className="text-xs text-muted-foreground"><Link to="/connexion" className="underline">Connectez-vous</Link> pour retrouver vos réservations.</p>}
        </div>
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
            <span className="font-semibold">{loading ? "Chargement…" : `${free} table(s) libre(s)`}</span>
            <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-full bg-success" /> Libre</span>
            <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-full bg-warning" /> Indisponible sur ce créneau</span>
          </div>
          <TableGrid tables={view} selected={tableId} onSelect={setTableId} />
        </div>
      </div>
    </div>
  );
}

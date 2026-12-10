import { FeedbackAlert, FieldFeedback } from "@/components/shared/FeedbackAlert";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { useNotificationFocus, resourceAttributes } from "@/lib/notification-navigation";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Armchair,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Coffee,
  DoorOpen,
  Info,
  Leaf,
  MapPin,
  RefreshCw,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type TableRecord } from "@/services/api";
import { timeSlots } from "@/data/mock";
import { useStore } from "@/lib/store";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { reservationBlockReason, normalizeVisitorName } from "@/lib/reservation-form";

export const Route = createFileRoute("/reservation")({
  head: () => ({
    meta: [
      { title: "Réserver une table — Plan du café | SmartCafé" },
      {
        name: "description",
        content:
          "Explorez notre plan de salle, consultez les disponibilités en temps réel et réservez une table SmartCafé.",
      },
    ],
  }),
  component: ReservationPage,
});

type FloorZone = "Terrasse" | "Salle" | "Salon";
const statusLabels: Record<string, string> = {
  en_attente: "En attente de confirmation",
  confirmee: "Confirmée",
  refusee: "Refusée",
  annulee: "Annulée",
  terminee: "Terminée",
};
const zoneOptions: Array<{ name: FloorZone; icon: typeof Coffee; detail: string }> = [
  { name: "Terrasse", icon: Leaf, detail: "Un coin de fraîcheur" },
  { name: "Salle", icon: Coffee, detail: "Au cœur du café" },
  { name: "Salon", icon: Armchair, detail: "L'espace cosy" },
];
const formatZone = (zone: string): FloorZone => {
  const value = zone.toLowerCase();
  if (value.includes("terrasse")) return "Terrasse";
  if (value.includes("salon")) return "Salon";
  return "Salle";
};
const localDate = (offset = 0) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const d = new Date(`${p["year"]}-${p["month"]}-${p["day"]}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

function FloorTable({
  table,
  selected,
  isFree,
  isLoading,
  onSelect,
}: {
  table: TableRecord;
  selected: boolean;
  isFree: boolean;
  isLoading: boolean;
  onSelect: (id: number) => void;
}) {
  const canSelect = !isLoading && isFree;
  const isLarge = table.capacity >= 6;
  return (
    <button
      type="button"
      disabled={!canSelect}
      onClick={() => onSelect(table.id)}
      aria-label={`Table ${table.tableNumber}, ${table.capacity} places, ${isLoading ? "vérification en cours" : isFree ? "disponible" : "indisponible"}`}
      aria-pressed={selected}
      title={`Table ${table.tableNumber} · ${table.capacity} places · ${isFree ? "Libre" : "Indisponible"}`}
      className={`group relative flex min-h-[124px] items-center justify-center rounded-2xl border p-3 transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400/50 sm:min-h-[136px] ${
        selected
          ? "z-10 border-amber-500 bg-[#fff6e8] shadow-[0_0_0_3px_rgba(200,135,65,0.20),0_14px_32px_rgba(71,42,24,0.12)] scale-[1.03]"
          : isFree && !isLoading
            ? "border-[#d5dccb] bg-[#f7faf1] hover:-translate-y-1 hover:border-[#8fa481] hover:shadow-lg"
            : "cursor-not-allowed border-[#e8ddd5] bg-[#f5efeb] opacity-70"
      }`}
    >
      <span
        className={`absolute right-3 top-3 h-2.5 w-2.5 rounded-full ${isLoading ? "bg-[#d0c1b3] animate-pulse" : isFree ? "bg-[#719875]" : "bg-[#c38478]"}`}
      />
      {selected && (
        <span className="absolute left-2 top-2 rounded-full bg-[#4d3527] p-1 text-white">
          <Check className="h-3 w-3" />
        </span>
      )}
      {/* Une chaise visible par place : les tables de 2, 4, 6 et 8 places
          ont désormais un mobilier cohérent avec leur capacité réelle. */}
      <div className="pointer-events-none relative flex h-[94px] w-[128px] items-center justify-center sm:h-[100px] sm:w-[140px]">
        {Array.from({ length: table.capacity }, (_, index) => {
          // Maximum 8 chaises à l'écran pour les capacités inhabituelles.
          // Le nombre exact de places reste affiché sur la table.
          if (index >= 8) return null;
          const count = Math.min(table.capacity, 8);
          const sides =
            count <= 2
              ? ["left", "right"]
              : count <= 4
                ? ["top", "right", "bottom", "left"]
                : count <= 6
                  ? ["top", "top", "right", "bottom", "bottom", "left"]
                  : ["top", "top", "right", "right", "bottom", "bottom", "left", "left"];
          const side = sides[index];
          const sameSideBefore = sides.slice(0, index).filter((value) => value === side).length;
          const sameSideCount = sides.filter((value) => value === side).length;
          const offset = sameSideCount === 1 ? "50%" : sameSideBefore === 0 ? "35%" : "65%";
          const placement =
            side === "top" || side === "bottom"
              ? {
                  left: offset,
                  transform: "translateX(-50%)",
                  ...(side === "top" ? { top: 1 } : { bottom: 1 }),
                }
              : {
                  top: offset,
                  transform: "translateY(-50%)",
                  ...(side === "left" ? { left: 1 } : { right: 1 }),
                };
          return (
            <span
              key={`chair-${table.id}-${index}`}
              aria-hidden="true"
              style={placement}
              className={`absolute z-0 border border-[#b99474] bg-[#d8b996] shadow-sm ${side === "top" || side === "bottom" ? "h-3 w-7 rounded-md" : "h-7 w-3 rounded-md"}`}
            />
          );
        })}
        <div
          className={`relative z-10 flex flex-col items-center justify-center border-2 border-[#bd9974] bg-[#e8d2b4] shadow-[0_4px_0_#cfac87,0_8px_16px_rgba(62,35,21,0.13)] ${table.tableShape === "ronde" ? "h-[72px] w-[72px] rounded-full" : isLarge ? "h-[66px] w-[84px] rounded-2xl" : "h-[64px] w-[70px] rounded-2xl"}`}
        >
          <span className="font-display text-lg font-semibold text-[#503323]">
            T{table.tableNumber}
          </span>
          <span className="flex items-center gap-0.5 text-[10px] font-medium text-[#765442]">
            <Users className="h-3 w-3" /> {table.capacity} places
          </span>
        </div>
      </div>
      <span
        className={`absolute bottom-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${selected ? "bg-[#4d3527] text-white" : isFree ? "bg-[#e3efde] text-[#426443]" : "bg-[#efded8] text-[#985a50]"}`}
      >
        {isLoading ? "Vérification…" : isFree ? "Disponible" : "Indisponible"}
      </span>
    </button>
  );
}

export function ReservationPage() {
  const guestTracking = useGuestNotifications();
  const { role, user, authLoading } = useStore();
  const [date, setDate] = useState(localDate(1));
  const [time, setTime] = useState("10:00");
  const [people, setPeople] = useState(2);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [zone, setZone] = useState<FloorZone | "Toutes">("Toutes");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [emailRequired, setEmailRequired] = useState<boolean | null>(null);
  const [emailCode, setEmailCode] = useState("");
  const [emailProof, setEmailProof] = useState("");
  const [proofDeadline, setProofDeadline] = useState(0);
  const emailLock = useRef(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailFailed, setEmailFailed] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .reservationConfig()
      .then((c) => {
        if (active) setEmailRequired(c.emailVerificationRequired);
      })
      .catch(() => {
        if (active) {
          setEmailFailed(true);
          setEmailMessage("Configuration de sécurité indisponible. Actualisez la page.");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!emailProof || !proofDeadline) return;
    const timer = window.setTimeout(
      () => {
        setEmailProof("");
        setEmailCode("");
        setEmailFailed(true);
        setEmailMessage("Vérification expirée. Demandez un nouveau code.");
      },
      Math.max(0, proofDeadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [emailProof, proofDeadline]);
  async function verifyEmail(send: boolean) {
    if (emailLock.current || submitLock.current) return;
    emailLock.current = true;
    setEmailBusy(true);
    setEmailMessage("");
    setEmailFailed(false);
    try {
      if (send) {
        setEmailProof("");
        await api.requestGuestEmail(email.trim());
        setEmailMessage("Code demandé. Consultez votre boîte e-mail.");
      } else {
        const requestedAt = Date.now();
        const result = await api.verifyGuestEmail(email.trim(), emailCode);
        if (!/^[a-f0-9]{64}$/.test(result.proof ?? ""))
          throw new Error("Réponse de vérification invalide. Demandez un nouveau code.");
        setEmailProof(result.proof);
        setProofDeadline(requestedAt + 15 * 60_000);
        setEmailMessage("Adresse vérifiée pour cette réservation.");
      }
    } catch (e) {
      setEmailFailed(true);
      setEmailMessage(e instanceof Error ? e.message : "Vérification impossible");
    } finally {
      emailLock.current = false;
      setEmailBusy(false);
    }
  }
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [availableIds, setAvailableIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const submitLock = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [guestCode, setGuestCode] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyName, setVerifyName] = useState("");
  const [verifyReference, setVerifyReference] = useState("");
  const [verifiedBooking, setVerifiedBooking] = useState<{
    reference: string;
    code: string;
  } | null>(null);
  const [canCancel, setCanCancel] = useState(false);
  const [bookingStatus, setBookingStatus] = useState("en_attente");
  const trackedStatus = useRef<string | null>(null);
  const trackedBooking = useRef(verifiedBooking);
  trackedBooking.current = verifiedBooking;
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [verifyFailed, setVerifyFailed] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const refreshAvailability = useRef<() => void>(() => {});
  useNotificationFocus("/reservation", (tab) => {
    if (guestTracking.booking) {
      setVerifyReference(guestTracking.booking.reference);
      setVerifyCode(guestTracking.booking.code);
      setVerifiedBooking(guestTracking.booking);
    }
  });

  useEffect(() => {
    if (guestTracking.booking) {
      setVerifyCode(guestTracking.booking.code);
      setVerifyReference(guestTracking.booking.reference);
      setVerifiedBooking(guestTracking.booking);
    }
  }, [guestTracking.booking]);

  const startsAt = useMemo(() => {
    const value = new Date(`${date}T${time}:00+01:00`);
    return date && Number.isFinite(value.getTime()) ? value.toISOString() : "";
  }, [date, time]);
  const slotKey = `${startsAt}|${people}`;
  const availabilityLoading = loading || loadedKey !== slotKey;
  const selected = tables.find((table) => table.id === selectedId) ?? null;
  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => a.tableNumber - b.tableNumber),
    [tables],
  );
  const capacityFree = sortedTables.filter(
    (table) => availableIds.has(table.id) && table.capacity >= people,
  ).length;

  useEffect(() => {
    let active = true;
    let pending = false;
    let queued = false;
    // A slot change requires a fresh answer. Background refreshes must not
    // invalidate a previously checked slot while a guest is typing an OTP.
    setLoading(true);
    setAvailabilityError(null);
    const refresh = () => {
      if (!active) return;
      if (pending) {
        queued = true;
        return;
      }
      if (!startsAt || new Date(startsAt).getTime() <= Date.now()) {
        setAvailableIds(new Set());
        setSelectedId(null);
        setLoadedKey(slotKey);
        setLoading(false);
        setAvailabilityError("Choisissez un créneau dans le futur.");
        return;
      }
      pending = true;
      Promise.all([api.getTables(), api.getAvailability(startsAt, people)])
        .then(([list, available]) => {
          if (!active) return;
          const ids = new Set(
            available.filter((table) => table.capacity >= people).map((table) => table.id),
          );
          setTables(list);
          setAvailableIds(ids);
          setSelectedId((previous) => (previous !== null && ids.has(previous) ? previous : null));
          setAvailabilityError(null);
        })
        .catch((reason: unknown) => {
          if (!active) return;
          // Keep the form and selection; fail closed until a new check succeeds.
          setAvailabilityError(
            reason instanceof Error
              ? reason.message
              : "Impossible de charger les disponibilités. Réessayez.",
          );
        })
        .finally(() => {
          pending = false;
          if (!active) return;
          setLoadedKey(slotKey);
          setLoading(false);
          if (queued) {
            queued = false;
            refresh();
          }
        });
    };
    refreshAvailability.current = refresh;
    refresh();
    return () => {
      active = false;
      refreshAvailability.current = () => {};
    };
  }, [startsAt, people, slotKey]);

  useLiveUpdates(() => {
    if (!submitLock.current) refreshAvailability.current();
  });
  const reservationEmail = role === "client" ? (user?.email ?? "") : email;
  const blockedReason = reservationBlockReason({
    authLoading,
    submitting,
    loading: availabilityLoading,
    availabilityError,
    startsAt,
    partySize: people,
    selectedId: selected?.id ?? null,
    availableIds,
    name,
    email: reservationEmail,
    phone,
    guest: role !== "client",
    emailRequired,
    emailProof,
    emailBusy,
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current || emailLock.current || blockedReason || selectedId === null) return;
    if (role !== "client" && emailRequired && Date.now() >= proofDeadline) {
      setEmailProof("");
      setEmailCode("");
      setEmailFailed(true);
      setEmailMessage("Vérification expirée. Demandez un nouveau code.");
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const reservation = await api.createReservation({
        visitorName: normalizeVisitorName(name),
        email: reservationEmail.trim(),
        ...(role !== "client"
          ? { phone: phone.trim(), ...(emailProof ? { emailProof } : {}) }
          : {}),
        startsAt,
        partySize: people,
        tableId: selectedId,
      });
      setEmailProof("");
      setEmailCode("");
      setEmailMessage("");
      setReference(reservation.reference);
      setBookingStatus(reservation.status ?? "en_attente");
      if (reservation.guestCode) {
        guestTracking.trackBooking({
          reference: reservation.reference,
          code: reservation.guestCode,
        });
        setVerifiedBooking({ reference: reservation.reference, code: reservation.guestCode });
        trackedStatus.current = reservation.status ?? "en_attente";
      }
      setGuestCode(reservation.guestCode ?? null);
      setVerifyCode(reservation.guestCode ?? "");

      setVerifyName(normalizeVisitorName(name));
      if (role !== "client") {
        setName("");
        setEmail("");
        setPhone("");
        setProofDeadline(0);
      }
      setVerifyReference(reservation.reference);
      setCanCancel(false);
      setSelectedId(null);
      refreshAvailability.current();
      toast.success("Réservation enregistrée ! Elle est en attente de confirmation du gérant.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "";
      setSubmitError(
        message ||
          "La réservation n’a pas pu être enregistrée. Vérifiez vos informations et réessayez.",
      );
      // A rolled-back booking does not consume the proof. Reset only an explicitly rejected proof.
      if (/vérification e-mail expirée|vérifiez votre adresse e-mail/i.test(message)) {
        setEmailProof("");
        setEmailCode("");
        setEmailMessage("Demandez un nouveau code de vérification.");
      }
      refreshAvailability.current();
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  async function verifyGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyFailed(false);
    setVerifyResult(null);
    setCanCancel(false);
    setVerifiedBooking(null);
    try {
      const booking = verifyReference.trim()
        ? await api.findGuestReference(verifyReference.trim().toUpperCase(), verifyCode.trim())
        : await api.verifyGuestReservation({
            visitorName: verifyName.trim(),
            code: verifyCode.trim(),
          });
      setVerifiedBooking({ reference: booking.reference, code: verifyCode.trim() });
      setVerifyReference(booking.reference);
      guestTracking.trackBooking({ reference: booking.reference, code: verifyCode.trim() });
      if (!reference || reference === booking.reference) setBookingStatus(booking.status);
      trackedStatus.current = booking.status;
      setCanCancel(
        !!verifyReference.trim() &&
          ["en_attente", "confirmee"].includes(booking.status) &&
          new Date(booking.startsAt).getTime() > Date.now(),
      );
      const statuses: Record<string, string> = {
        en_attente: "En attente de confirmation",
        confirmee: "Confirmée",
        refusee: "Refusée",
        annulee: "Annulée",
        terminee: "Terminée",
      };
      setVerifyResult(
        `Réservation ${booking.reference} : ${statuses[booking.status] ?? booking.status}.`,
      );
    } catch {
      setVerifyFailed(true);
      setVerifyResult("Réservation non retrouvée : vérifiez votre code et vos informations.");
    } finally {
      setVerifyBusy(false);
    }
  }

  useEffect(() => {
    const b = guestTracking.bookingStatus;
    if (
      !b ||
      !verifiedBooking ||
      guestTracking.booking?.reference !== verifiedBooking.reference ||
      guestTracking.booking.code !== verifiedBooking.code
    )
      return;
    trackedStatus.current = b.status;
    if (!reference || reference === b.reference) setBookingStatus(b.status);
    setVerifyResult(`Réservation ${b.reference} : ${statusLabels[b.status] ?? b.status}.`);
    setCanCancel(
      ["en_attente", "confirmee"].includes(b.status) && new Date(b.startsAt).getTime() > Date.now(),
    );
  }, [
    guestTracking.bookingStatus,
    guestTracking.booking?.reference,
    guestTracking.booking?.code,
    verifiedBooking,
    reference,
  ]);
  useLiveUpdates(
    async () => {
      if (!verifiedBooking) return;
      const key = verifiedBooking.reference;
      try {
        const b = await api.findGuestReference(key, verifiedBooking.code);
        if (
          trackedBooking.current?.reference !== key ||
          trackedBooking.current.code !== verifiedBooking.code
        )
          return;
        if (trackedStatus.current !== null && trackedStatus.current !== b.status)
          toast.info(`Réservation : ${statusLabels[b.status] ?? b.status}`);
        trackedStatus.current = b.status;
        guestTracking.trackBooking(verifiedBooking);
        if (!reference || reference === b.reference) setBookingStatus(b.status);
        setVerifyResult(`Réservation ${b.reference} : ${statusLabels[b.status] ?? b.status}.`);
        setCanCancel(
          ["en_attente", "confirmee"].includes(b.status) &&
            new Date(b.startsAt).getTime() > Date.now(),
        );
      } catch {
        /* preserve the last verified status; polling retries */
      }
    },
    !!verifiedBooking &&
      (!guestTracking.managed ||
        guestTracking.booking?.reference !== verifiedBooking.reference ||
        guestTracking.booking.code !== verifiedBooking.code),
    verifiedBooking ? { kind: "reservation", ...verifiedBooking } : undefined,
  );

  async function cancelGuest() {
    if (
      !canCancel ||
      !verifiedBooking ||
      verifyBusy ||
      !window.confirm("Annuler cette réservation ?")
    )
      return;
    setVerifyBusy(true);
    try {
      setVerifyFailed(false);
      await api.cancelGuestReference(verifiedBooking.reference, verifiedBooking.code);
      setVerifyResult("Réservation annulée.");
      setBookingStatus("annulee");
      trackedStatus.current = "annulee";
      setCanCancel(false);
      void guestTracking.refreshBooking().catch(() => {});
      refreshAvailability.current();
    } catch (e) {
      setVerifyFailed(true);
      setVerifyResult(e instanceof Error ? e.message : "Annulation impossible");
    } finally {
      setVerifyBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f3ec] text-[#39271e]">
      <div className="mx-auto max-w-[1450px] px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              Choisissez votre <span className="italic text-[#bd8050]">table</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#78665b] sm:text-base">
              Explorez notre café comme si vous y étiez. Choisissez votre date, votre heure et votre
              coin préféré, puis réservez en quelques instants.
            </p>
          </div>
        </div>

        {reference && (
          <div
            role="status"
            className="mb-5 flex gap-3 rounded-2xl border border-[#bcd9b5] bg-[#eef8e9] p-5 text-sm text-[#345537]"
          >
            <Check className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-2">
              <strong>Réservation enregistrée !</strong>
              <p>
                Référence : <strong>{reference}</strong>
              </p>
              {guestCode && (
                <>
                  <p>
                    Code privé :{" "}
                    <strong className="rounded-lg bg-white px-3 py-1 text-lg tracking-[.16em]">
                      {guestCode}
                    </strong>
                  </p>
                  <p>
                    Conservez ce code privé avec votre référence ou votre nom complet pour consulter
                    le statut sans compte.{" "}
                    {bookingStatus === "en_attente"
                      ? "Le gérant doit encore la confirmer."
                      : `Statut : ${statusLabels[bookingStatus] ?? bookingStatus}.`}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        `Référence : ${reference}\nCode privé : ${guestCode}`,
                      );
                    }}
                  >
                    Copier mon reçu
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
        <details
          {...(verifiedBooking
            ? resourceAttributes("guest-booking", verifiedBooking.reference)
            : {})}
          open={!!verifiedBooking}
          className="mb-6 rounded-[24px] border border-[#e8d9cb] bg-white p-5 shadow-sm"
        >
          <summary className="cursor-pointer font-semibold">
            J’ai déjà réservé sans compte · Vérifier ma réservation
          </summary>
          <form onSubmit={verifyGuest} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Référence publique
              <Input
                className="mt-1 font-mono uppercase"
                maxLength={13}
                value={verifyReference}
                onChange={(e) => {
                  setVerifyReference(e.target.value.toUpperCase());
                  setCanCancel(false);
                  setVerifiedBooking(null);
                  setVerifyResult(null);
                  trackedStatus.current = null;
                }}
                placeholder="SC-XXXXXXXXXX"
              />
            </label>
            {!verifyReference && (
              <label className="text-sm">
                Nom complet (ancien suivi)
                <Input
                  className="mt-1"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={verifyName}
                  onChange={(e) => setVerifyName(e.target.value)}
                  placeholder="Nom indiqué à la réservation"
                />
              </label>
            )}
            <label className="text-sm">
              Code privé
              <Input
                className="mt-1 font-mono uppercase tracking-widest"
                required
                maxLength={10}
                autoComplete="off"
                value={verifyCode}
                onChange={(e) => {
                  setVerifyCode(e.target.value.toUpperCase());
                  setCanCancel(false);
                  setVerifiedBooking(null);
                  setVerifyResult(null);
                  trackedStatus.current = null;
                }}
                placeholder="Ex. K7M4P9R2TX"
              />
            </label>
            <Button type="submit" className="sm:col-span-2" disabled={verifyBusy}>
              {verifyBusy ? "Vérification…" : "Vérifier ma réservation"}
            </Button>
            {canCancel && (
              <Button
                type="button"
                variant="outline"
                disabled={verifyBusy}
                onClick={() => void cancelGuest()}
              >
                Annuler ma réservation
              </Button>
            )}
            {verifyResult && (
              <div className="sm:col-span-2">
                <FeedbackAlert
                  kind={verifyFailed ? "error" : "info"}
                  message={verifyResult}
                  onClose={() => setVerifyResult(null)}
                />
              </div>
            )}
          </form>
          {verifiedBooking && verifiedBooking.code === verifyCode.trim() && (
            <Button asChild variant="outline" className="mt-3">
              <Link to="/reclamations">Mes réclamations</Link>
            </Button>
          )}
        </details>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
          <section
            className="min-w-0 overflow-hidden rounded-[28px] border border-[#e8d9cb] bg-[#fffdfa] shadow-[0_18px_50px_rgba(75,44,28,0.07)]"
            aria-labelledby="floor-heading"
          >
            <div className="border-b border-[#efe6dc] bg-white px-5 py-5 sm:px-7">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 id="floor-heading" className="flex items-center gap-2 text-lg font-semibold">
                    <MapPin className="h-5 w-5 text-[#b77f4e]" /> Plan interactif du café
                  </h2>
                  <p className="mt-1 text-xs text-[#8d7a6f]">
                    Disposition indicative des tables · disponibilités réelles selon le créneau
                    choisi
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#719875]" /> Libre{" "}
                  <span className="ml-2 h-2.5 w-2.5 rounded-full bg-[#c38478]" /> Indisponible{" "}
                  <span className="ml-2 h-2.5 w-2.5 rounded-full bg-[#d7a75e]" /> Choisie
                </div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div>
                  <Label
                    htmlFor="reservation-date"
                    className="mb-1.5 flex items-center gap-1.5 text-xs"
                  >
                    <CalendarDays className="h-3.5 w-3.5" /> Date
                  </Label>
                  <Input
                    id="reservation-date"
                    type="date"
                    min={localDate()}
                    value={date}
                    disabled={submitting}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSelectedId(null);
                      setSubmitError(null);
                    }}
                    className="bg-[#fcf8f3]"
                  />
                </div>
                <div>
                  <Label
                    htmlFor="reservation-time"
                    className="mb-1.5 flex items-center gap-1.5 text-xs"
                  >
                    <Clock3 className="h-3.5 w-3.5" /> Heure (Tunis)
                  </Label>
                  <select
                    id="reservation-time"
                    value={time}
                    disabled={submitting}
                    onChange={(e) => {
                      setTime(e.target.value);
                      setSelectedId(null);
                      setSubmitError(null);
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-[#fcf8f3] px-3 text-sm"
                  >
                    {timeSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label
                    htmlFor="reservation-people"
                    className="mb-1.5 flex items-center gap-1.5 text-xs"
                  >
                    <Users className="h-3.5 w-3.5" /> Personnes
                  </Label>
                  <Input
                    id="reservation-people"
                    type="number"
                    min={1}
                    max={20}
                    value={people}
                    disabled={submitting}
                    onChange={(e) => {
                      setPeople(Math.min(20, Math.max(1, Number(e.target.value) || 1)));
                      setSelectedId(null);
                      setSubmitError(null);
                    }}
                    className="bg-[#fcf8f3]"
                  />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#826e61]">Zones :</span>
                {(["Toutes", "Terrasse", "Salle", "Salon"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setZone(option)}
                    aria-pressed={zone === option}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${zone === option ? "border-[#4b3022] bg-[#4b3022] text-white" : "border-[#e8dacd] bg-[#fffaf4] text-[#776255] hover:border-[#bc9577]"}`}
                  >
                    {option === "Toutes" ? "Tout le café" : option}
                  </button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-xs"
                  disabled={availabilityLoading || submitting}
                  onClick={() => refreshAvailability.current()}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Actualiser
                </Button>
              </div>
            </div>

            <div className="bg-[#f9f4ed] p-4 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8dbca] bg-white/85 px-4 py-3 text-xs">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#719875]" />{" "}
                  {availabilityLoading
                    ? "Recherche des disponibilités…"
                    : `${capacityFree} table${capacityFree > 1 ? "s" : ""} disponible${capacityFree > 1 ? "s" : ""} pour ${people} personne${people > 1 ? "s" : ""}`}
                </span>
                <span className="text-[#998173]">
                  Créneau de 90 minutes · confirmation par le gérant
                </span>
              </div>
              {availabilityError && (
                <FeedbackAlert
                  message={availabilityError}
                  onClose={() => setAvailabilityError(null)}
                />
              )}

              <div className="space-y-5">
                {zoneOptions
                  .filter((item) => zone === "Toutes" || item.name === zone)
                  .map((item) => {
                    const Icon = item.icon;
                    const items = sortedTables.filter(
                      (table) => formatZone(table.zone) === item.name,
                    );
                    return (
                      <div
                        key={item.name}
                        className={`relative overflow-hidden rounded-[22px] border p-4 sm:p-5 ${item.name === "Terrasse" ? "border-[#dce6d1] bg-[#eff3e8]" : item.name === "Salon" ? "border-[#ecdcc9] bg-[#f5ede3]" : "border-[#e7d9c8] bg-[#fbf7ef]"}`}
                      >
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#93633e]">
                              <Icon className="h-4.5 w-4.5" />
                            </div>
                            <div>
                              <h3 className="font-semibold">{item.name}</h3>
                              <p className="text-[11px] text-[#927d6e]">{item.detail}</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-white/75 px-3 py-1 text-xs font-medium text-[#736051]">
                            {items.filter((t) => availableIds.has(t.id)).length} libre(s)
                          </span>
                        </div>
                        {items.length > 0 ? (
                          <>
                            {items.every((t) => t.layoutX != null && t.layoutY != null) && (
                              <div
                                className="relative hidden min-h-[420px] rounded-2xl border border-dashed border-[#d9c6b0] bg-[radial-gradient(#e8d8c8_1px,transparent_1px)] [background-size:24px_24px] sm:block"
                                aria-label={`Plan de ${item.name}`}
                              >
                                {items.map((table) => (
                                  <div
                                    key={table.id}
                                    className="absolute w-[180px] -translate-x-1/2 -translate-y-1/2"
                                    style={{
                                      left: `${Math.min(85, Math.max(15, table.layoutX ?? 50))}%`,
                                      top: `${Math.min(78, Math.max(22, table.layoutY ?? 50))}%`,
                                    }}
                                  >
                                    <FloorTable
                                      table={table}
                                      selected={selectedId === table.id}
                                      isFree={availableIds.has(table.id)}
                                      isLoading={
                                        availabilityLoading || submitting || !!availabilityError
                                      }
                                      onSelect={(id) => {
                                        setSelectedId(id);
                                        setSubmitError(null);
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                            <div
                              className={`${items.every((t) => t.layoutX != null && t.layoutY != null) ? "grid sm:hidden" : "grid"} grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4`}
                            >
                              {items.map((table) => (
                                <FloorTable
                                  key={table.id}
                                  table={table}
                                  selected={selectedId === table.id}
                                  isFree={availableIds.has(table.id)}
                                  isLoading={
                                    availabilityLoading || submitting || !!availabilityError
                                  }
                                  onSelect={(id) => {
                                    setSelectedId(id);
                                    setSubmitError(null);
                                  }}
                                />
                              ))}
                            </div>
                          </>
                        ) : (
                          <p className="rounded-xl border border-dashed border-[#ddccbb] p-8 text-center text-sm text-[#917d70]">
                            Aucune table configurée dans cette zone.
                          </p>
                        )}
                        {item.name === "Terrasse" && (
                          <div className="mt-4 flex items-center justify-between border-t border-[#dce5d2] pt-3 text-[11px] text-[#77916d]">
                            <span className="flex items-center gap-1">
                              <Leaf className="h-3.5 w-3.5" /> Espace extérieur
                            </span>
                            <span>Plantes & lumière naturelle</span>
                          </div>
                        )}
                        {item.name === "Salle" && (
                          <div className="mt-4 flex items-center justify-between border-t border-[#e6d9c8] pt-3 text-[11px] text-[#997b62]">
                            <span className="flex items-center gap-1">
                              <UtensilsCrossed className="h-3.5 w-3.5" /> Comptoir café
                            </span>
                            <span className="flex items-center gap-1">
                              <DoorOpen className="h-3.5 w-3.5" /> Entrée
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
              <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-[#907e71]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Ce plan représente les zones et les
                tables configurées dans SmartCafé ; les positions sont schématiques. Les
                disponibilités sont vérifiées avant la confirmation de votre réservation.
              </p>
            </div>
          </section>

          <aside
            className="flex max-h-[calc(100dvh-1rem)] min-h-0 flex-col overflow-hidden xl:max-h-[calc(100dvh-7rem)] rounded-[28px] border border-[#e8d9cb] bg-white shadow-[0_18px_50px_rgba(75,44,28,0.07)] xl:sticky xl:top-24"
            aria-label="Formulaire de réservation"
          >
            <div className="shrink-0 bg-[#37241b] px-5 py-3 text-white sm:px-6">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-[#d5a776]">
                <Coffee className="h-4 w-4" /> Votre réservation
              </div>
              <h2 className="font-display text-2xl">Votre place vous attend</h2>
              <p className="mt-2 text-sm leading-5 text-[#ccb8aa]">
                Choisissez une table sur le plan pour continuer.
              </p>
            </div>
            <form
              onSubmit={submit}
              onInvalid={(event) => {
                const field = event.target as HTMLInputElement;
                setSubmitError(
                  field.validationMessage || "Vérifiez les informations du formulaire.",
                );
              }}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <div
                  className={`rounded-2xl border p-4 ${selected ? "border-[#d8b28b] bg-[#fff7eb]" : "border-dashed border-[#e3d5c6] bg-[#faf7f2]"}`}
                >
                  {selected ? (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#9f754e]">
                          Table sélectionnée
                        </span>
                        <p className="mt-1 font-display text-2xl font-semibold">
                          Table T{selected.tableNumber}
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-[#826c59]">
                          <MapPin className="h-3.5 w-3.5" /> {selected.zone}{" "}
                          <Users className="ml-2 h-3.5 w-3.5" /> {selected.capacity} places
                        </p>
                      </div>
                      <span className="rounded-xl bg-[#dfead9] p-2 text-[#567651]">
                        <Check className="h-5 w-5" />
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <MapPin className="h-7 w-7 text-[#c4aa94]" />
                      <div>
                        <p className="text-sm font-semibold">Aucune table choisie</p>
                        <p className="text-xs text-[#938175]">
                          Cliquez sur une table verte du plan.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#faf6f0] p-3 text-xs">
                  <div>
                    <p className="text-[#988274]">Date</p>
                    <p className="mt-1 font-semibold">
                      {date
                        ? new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
                            day: "numeric",
                            month: "short",
                          })
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#988274]">Horaire</p>
                    <p className="mt-1 font-semibold">
                      {time} · {people} pers.
                    </p>
                  </div>
                </div>
                <div>
                  <Label htmlFor="customer-name" className="mb-1.5 block text-xs">
                    Nom complet
                  </Label>
                  <Input
                    id="customer-name"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Votre nom et prénom"
                    value={name}
                    disabled={submitting}
                    onChange={(e) => {
                      setName(e.target.value);
                      setSubmitError(null);
                    }}
                  />
                </div>
                <div>
                  <Label htmlFor="customer-email" className="mb-1.5 block text-xs">
                    Adresse e-mail
                  </Label>
                  <Input
                    id="customer-email"
                    onBlur={() => setEmailTouched(true)}
                    aria-invalid={
                      emailTouched && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reservationEmail.trim())
                    }
                    aria-describedby={
                      emailTouched && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reservationEmail.trim())
                        ? "reservation-email-error"
                        : undefined
                    }
                    required
                    type="email"
                    autoComplete="email"
                    placeholder="vous@exemple.com"
                    value={reservationEmail}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailProof("");
                      setEmailCode("");
                      setEmailMessage("");
                      setSubmitError(null);
                    }}
                    disabled={emailBusy || submitting || role === "client"}
                  />
                  {emailTouched && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reservationEmail.trim()) && (
                    <FieldFeedback
                      id="reservation-email-error"
                      message="Veuillez saisir une adresse email valide."
                    />
                  )}
                </div>
                {role !== "client" && (
                  <>
                    <div>
                      <Label htmlFor="customer-phone" className="mb-1.5 block text-xs">
                        Téléphone
                      </Label>
                      <Input
                        id="customer-phone"
                        required
                        type="tel"
                        autoComplete="tel"
                        maxLength={30}
                        placeholder="+216 XX XXX XXX"
                        value={phone}
                        disabled={submitting}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setSubmitError(null);
                        }}
                      />
                    </div>
                    {emailRequired && (
                      <div className="space-y-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          disabled={emailBusy || submitting || !email}
                          onClick={() => void verifyEmail(true)}
                        >
                          Envoyer un code par e-mail
                        </Button>
                        <Input
                          aria-label="Code e-mail"
                          inputMode="numeric"
                          maxLength={6}
                          value={emailCode}
                          disabled={emailBusy || submitting}
                          onChange={(e) => setEmailCode(e.target.value)}
                          placeholder="Code à 6 chiffres"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          disabled={
                            emailBusy || submitting || !!emailProof || !/^\d{6}$/.test(emailCode)
                          }
                          onClick={() => void verifyEmail(false)}
                        >
                          Vérifier le code
                        </Button>
                      </div>
                    )}
                    {emailMessage && (
                      <FeedbackAlert
                        kind={emailFailed ? "error" : emailProof ? "success" : "info"}
                        message={emailMessage}
                        onClose={() => setEmailMessage("")}
                      />
                    )}
                  </>
                )}
                {submitError && (
                  <FeedbackAlert message={submitError} onClose={() => setSubmitError(null)} />
                )}
              </div>
              <div className="shrink-0 space-y-2 border-t bg-white px-4 py-3 sm:px-6">
                <p id="reservation-submit-status" role="status" className="text-xs text-[#826c59]">
                  {blockedReason ?? "Vous pouvez confirmer votre demande."}
                </p>
                <Button
                  type="submit"
                  disabled={!!blockedReason}
                  aria-describedby="reservation-submit-status"
                  className="h-12 w-full rounded-xl bg-[#493022] text-white hover:bg-[#65422d]"
                >
                  {submitting ? "Enregistrement…" : "Confirmer ma demande"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <p className="text-center text-[11px] leading-5 text-[#927f72]">
                  Après confirmation, votre demande sera transmise au gérant.
                </p>
                {role !== "client" && (
                  <p className="border-t border-[#eee3d9] pt-3 text-center text-xs text-[#847267]">
                    <Link to="/connexion" className="font-semibold text-[#85532f] underline">
                      Connectez-vous
                    </Link>{" "}
                    pour retrouver facilement vos réservations.
                  </p>
                )}
              </div>
            </form>
          </aside>
        </div>
      </div>
    </div>
  );
}

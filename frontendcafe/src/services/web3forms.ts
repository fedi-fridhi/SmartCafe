import type { ReservationRecord } from "./api";

const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
const NOTIFICATION_PREFIX = "smartcafe:web3forms:reservation:";
const inFlightNotifications = new Set<string>();

interface Web3FormsResponse {
  success?: boolean;
  message?: string;
}

function notificationKey(reservation: ReservationRecord): string {
  return `${NOTIFICATION_PREFIX}${reservation.id}:${reservation.reference}`;
}

function wasSent(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "sent";
  } catch {
    return false;
  }
}

function markSent(key: string): void {
  try {
    sessionStorage.setItem(key, "sent");
  } catch {
    // Notification delivery remains successful even if browser storage is unavailable.
  }
}

export async function notifyManagerOfReservation(reservation: ReservationRecord): Promise<"sent" | "skipped" | "failed"> {
  const accessKey = import.meta.env["VITE_WEB3FORMS_ACCESS_KEY"] as string | undefined;
  if (!accessKey) return "failed";

  const key = notificationKey(reservation);
  if (wasSent(key)) return "skipped";
  if (inFlightNotifications.has(key)) return "skipped";
  inFlightNotifications.add(key);

  const startsAt = new Date(reservation.startsAt);
  const payload = new FormData();
  payload.append("access_key", accessKey);
  payload.append("subject", `Nouvelle réservation ${reservation.reference}`);
  payload.append("from_name", "SmartCafé");
  payload.append("email", reservation.email);
  payload.append("botcheck", "");
  payload.append("Référence", reservation.reference);
  payload.append("Date", startsAt.toLocaleDateString("fr-FR", { timeZone: "Africa/Tunis" }));
  payload.append("Heure", startsAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" }));
  payload.append("Nombre de personnes", String(reservation.partySize));
  payload.append("Nom du visiteur", reservation.visitorName);
  payload.append("E-mail du visiteur", reservation.email);
  payload.append("Téléphone", reservation.phone);
  payload.append("Table", String(reservation.tableId));

  try {
    const response = await fetch(WEB3FORMS_ENDPOINT, { method: "POST", body: payload });
    const result = await response.json() as Web3FormsResponse;
    if (!response.ok || result.success !== true) return "failed";
    markSent(key);
    return "sent";
  } catch {
    return "failed";
  } finally {
    inFlightNotifications.delete(key);
  }
}

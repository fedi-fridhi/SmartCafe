// Couche API du projet SmartCafé — produits, tables, réservations et commandes sur NestJS/MySQL.
import * as mock from "@/data/mock";
import { apiFeedback } from "@/lib/api-feedback";

// Local network support: mobile visitors use the PC LAN IP instead of their own localhost.
// In deployment, explicitly configure VITE_API_URL (same-origin proxy is preferred).
const API_URL =
  import.meta.env["VITE_API_URL"] ||
  (import.meta.env.DEV
    ? `http://${typeof window === "undefined" ? "localhost" : window.location.hostname}:3000/api`
    : "/api"); // Production: same-origin behind the Terraform L5 Nginx reverse proxy
const apiOrigin = new URL(
  API_URL,
  typeof window === "undefined" ? "http://localhost" : window.location.origin,
).origin;
function normalizeProduct<T extends { image: string }>(product: T): T {
  let image = product.image || "";
  if (/^https?:\/\/(localhost|127\.0\.0\.1):3000\//i.test(image)) {
    image = image.replace(
      /^https?:\/\/(localhost|127\.0\.0\.1):3000/i,
      API_URL.startsWith("/") ? "" : apiOrigin,
    );
  } else if (image.startsWith("/images/")) {
    image = API_URL.startsWith("/") ? image : `${apiOrigin}${image}`;
  }
  return { ...product, image };
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...(init?.body instanceof FormData
        ? {}
        : { headers: { "Content-Type": "application/json" } }),
      credentials: "include",
      signal: AbortSignal.timeout(8000),
      ...init,
    });
  } catch {
    throw new Error("Le service est momentanément indisponible. Réessayez dans quelques instants.");
  }
  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as {
      message?: string | string[];
      code?: string;
    } | null;
    throw new Error(apiFeedback(res.status, payload));
  }
  return res.json() as Promise<T>;
}

async function downloadPdf(path: string, paymentId: number, init?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    signal: AbortSignal.timeout(8000),
    ...init,
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("application/pdf"))
    throw new Error("Reçu indisponible ou accès non autorisé.");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `SC-R-${paymentId}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: mock.Role;
}

export type RegistrationResult = AuthUser | { verificationRequired: true };

export interface ServerAccount {
  id: number;
  email: string;
  name: string;
  role: "serveur" | "barista";
  active: boolean;
  createdAt: string;
}
export type DrinkOption = "standard" | "lait_avoine" | "caramel" | "chocolat" | `flavor:${number}`;
export interface CoffeeFlavor {
  id: number;
  name: string;
  price: number;
  active: boolean;
  productIds: string[];
}
export type CoffeeFlavorInput = Omit<CoffeeFlavor, "id">;
export interface ProductInput {
  name: string;
  description: string;
  price: number;
  costPrice?: number | null;
  category: mock.Category;
  image: string;
  bestseller?: boolean;
  available?: boolean;
  stockQuantity?: number | null;
}

export interface TableRecord {
  id: number;
  tableNumber: number;
  capacity: number;
  zone: string;
  status: "libre" | "occupee" | "en_nettoyage" | "reservee" | "indisponible";
  cleanliness: "propre" | "a_nettoyer" | "nettoyage_en_cours";
  layoutX: number | null;
  layoutY: number | null;
  tableShape: "ronde" | "rectangulaire";
  occupiedSince?: string | null;
}

export interface ReservationRecord {
  id: number;
  reference: string;
  visitorName: string;
  email: string;
  startsAt: string;
  durationMinutes: number;
  partySize: number;
  tableId: number;
  status: "en_attente" | "confirmee" | "refusee" | "annulee" | "terminee";
  clientId: number | null;
  guestCode?: string;
}
export interface LoyaltySummary {
  points: number;
  rewards: Array<{
    id: number;
    name: string;
    description: string;
    pointsCost: number;
    active: boolean;
  }>;
  transactions: Array<{ id: number; pointsDelta: number; reason: string; createdAt: string }>;
}
export interface ComplaintRecord {
  id: number;
  reason?: string | null;
  customerName?: string | null;
  reservationId?: number | null;
  orderId?: number | null;
  subject?: string;
  description: string;
  status: string;
  response: string | null;
  createdAt: string;
  respondedAt: string | null;
  replies?: Array<{ id: number; response: string; createdAt: string; authorKind?: string }>;
}
export interface NotificationRecord {
  id: number;
  eventKey: string;
  kind: string;
  title: string;
  message: string;
  resourceId: number | null;
  recipientUserId: number | null;
  readAt: string | null;
  createdAt: string;
}
export interface OrderRecord {
  id: number;
  reference: string;
  guestName?: string | null;
  tableId: number;
  status: mock.OrderStatus;
  paymentStatus: "non_paye" | "partiel" | "paye" | "rembourse";
  staffArchived?: boolean;
  paidAmount?: number;
  paymentRequest?: {
    reference: string;
    status: string;
    method: string;
    totalAmount: number;
  } | null;
  total: number;
  items: Array<{
    productId: string;
    productName: string;
    flavorName?: string | null;
    flavorPrice?: number | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  createdAt: string;
}

export type ApprovalStatus = "pending" | "authorized" | "approved" | "refused" | "expired";
export interface OrderApproval {
  id: number;
  tableId: number;
  tableNumber: number;
  customerName: string;
  items: Array<{ productName: string; quantity: number; unitPrice: number; lineTotal: number }>;
  amount: number;
  balance: number;
  reason: string;
  status: ApprovalStatus;
  codeReady?: boolean;
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy?: number | null;
  decisionReason: string | null;
  orderId?: number | null;
  reference?: string;
  guestName?: string;
  trackingToken?: string;
}
export type OrderSubmission =
  (OrderRecord & { trackingToken?: string }) | { approval: OrderApproval; replayed?: boolean };
export interface GuestOrderTracking {
  reference?: string; // reçu informatif, non nécessaire pour la vérification
  trackingToken: string;
  guestName: string;
}
export interface ConsumptionStatus {
  tableId: number;
  tableNumber: number;
  dueAt: string;
  state: "ok" | "reminder" | "expired";
}
export interface GuestOrderStatus {
  activeOccupation?: boolean;
  consumption?: ConsumptionStatus | null;
  reference: string;
  guestName?: string | null;
  status: mock.OrderStatus;
  paymentStatus: OrderRecord["paymentStatus"];
  total: number;
  paidAmount?: number;
  paymentRequest?: {
    reference: string;
    status: string;
    method: string;
    totalAmount: number;
  } | null;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; unitPrice: number }>;
}

export interface StaffPaymentRow {
  employeeId: number;
  employeeName: string;
  payments: number;
  orders: number;
  cash: number;
  card: number;
  legacyCard: number;
  principal: number;
  tips: number;
  refunds: number;
  refundedTips: number;
  lastPayment: string | null;
}
export interface StaffPaymentDetail {
  id: number;
  employeeId: number;
  employeeName: string;
  kind: "payment" | "refund";
  method: string;
  amount: number;
  tip: number;
  cashReceived: number | null;
  cashChange: number | null;
  createdAt: string;
  tpeReference: string | null;
  reference: string;
  tableNumber: number;
  customerName: string;
}
export interface StaffHistoryRow {
  id: number;
  reference: string;
  status: string;
  createdAt: string;
  tableNumber: number;
  archivedAt: string | null;
}
export type GuestNoteState = { id: string; readAt: string | null; deletedAt: string | null };
export const api = {
  socketOrigin: () => apiOrigin,
  consumptionStatus: () => http<ConsumptionStatus[]>("/tables/consumption"),
  notificationsFor: (role: "gerant" | "serveur" | "barista" | "client") =>
    http<NotificationRecord[]>(`${role === "gerant" ? "" : "/" + role}/notifications`),
  notificationsCountFor: (role: "gerant" | "serveur" | "barista" | "client") =>
    http<{ count: number }>(`${role === "gerant" ? "" : "/" + role}/notifications/unread-count`),
  readFor: (role: "gerant" | "serveur" | "barista" | "client", id?: number) =>
    http(
      `${role === "gerant" ? "" : "/" + role}/notifications/${id === undefined ? "read-all" : id + "/read"}`,
      { method: "PATCH" },
    ),
  deleteNotifications: (
    role: "gerant" | "serveur" | "barista" | "client",
    target: number | "read" | "all",
  ) =>
    http(
      `${role === "gerant" ? "" : "/" + role}/notifications${target === "all" ? "" : "/" + target}`,
      { method: "DELETE" },
    ),
  guestNoteState: (
    action: "list" | "read" | "delete",
    ids: string[],
    booking?: { reference: string; code: string },
    order?: GuestOrderTracking,
  ) =>
    http<GuestNoteState[]>("/guest-session/notification-state", {
      method: "POST",
      body: JSON.stringify({
        action,
        ids,
        booking,
        order: order
          ? { guestName: order.guestName, trackingToken: order.trackingToken }
          : undefined,
      }),
    }),
  staffPayments: (from: string, to: string, employee?: number, method?: string) =>
    http<{
      rows: StaffPaymentRow[];
      payments: StaffPaymentDetail[];
      overallOrders: number;
      historyLimit: number;
    }>(
      `/orders/staff-payments?${new URLSearchParams({ from, to, ...(employee ? { employee: String(employee) } : {}), ...(method ? { method } : {}) })}`,
    ),
  staffHistory: () => http<StaffHistoryRow[]>("/orders/staff-history"),
  archiveStaffOrder: (id?: number, restore = false) =>
    http<{ updated: number }>(
      id === undefined
        ? "/orders/staff-history/archive-all"
        : `/orders/staff-history/${id}/${restore ? "restore" : "archive"}`,
      { method: "POST" },
    ),
  liveEventsUrl: () => `${API_URL}/live/events`,
  login: (email: string, password: string) =>
    http<AuthUser>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  registerClient: (account: { name: string; email: string; password: string }) =>
    http<RegistrationResult>("/auth/register", {
      method: "POST",
      body: JSON.stringify(account),
    }),
  requestEmailCode: (email: string, password: string) =>
    http<{ ok: true }>("/auth/email/request", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  verifyEmailCode: (email: string, password: string, code: string) =>
    http<{ ok: true }>("/auth/email/verify", {
      method: "POST",
      body: JSON.stringify({ email, password, code }),
    }),
  restoreGuestSession: () =>
    http<{ booking: { reference: string; code: string } | null; order: GuestOrderTracking | null }>(
      "/guest-session",
    ),
  saveGuestBooking: (data: { reference: string; code: string }) =>
    http<{ ok: true }>("/guest-session/booking", { method: "POST", body: JSON.stringify(data) }),
  saveGuestOrder: (data: GuestOrderTracking) =>
    http<{ ok: true }>("/guest-session/order", { method: "POST", body: JSON.stringify(data) }),
  clearGuestSession: (kind?: "booking" | "order") =>
    http<{ ok: true }>("/guest-session/clear" + (kind ? "/" + kind : ""), { method: "POST" }),
  getCurrentUser: () => http<AuthUser>("/auth/me"),
  logout: () => http<{ ok: true }>("/auth/logout", { method: "POST" }),
  getServerAccounts: () => http<ServerAccount[]>("/users"),
  createServerAccount: (account: {
    name: string;
    email: string;
    password: string;
    role?: ServerAccount["role"];
  }) => http<ServerAccount>("/users", { method: "POST", body: JSON.stringify(account) }),
  updateServerAccount: (
    id: number,
    account: Partial<{ name: string; email: string; password: string }>,
  ) => http<ServerAccount>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(account) }),
  setStaffActive: (id: number, active: boolean) =>
    http<{ ok: true }>(`/users/${id}/${active ? "reactivate" : "deactivate"}`, { method: "PATCH" }),
  deleteServerAccount: (id: number) => http<{ ok: true }>(`/users/${id}`, { method: "DELETE" }),
  getTables: () => http<TableRecord[]>("/tables"),
  createTable: (table: { tableNumber: number; capacity: number; zone: string }) =>
    http<TableRecord>("/tables", { method: "POST", body: JSON.stringify(table) }),
  updateTable: (
    id: number,
    table: Partial<{
      tableNumber: number;
      capacity: number;
      zone: string;
      status: TableRecord["status"];
      layoutX: number;
      layoutY: number;
      tableShape: TableRecord["tableShape"];
    }>,
  ) => http<TableRecord>(`/tables/${id}`, { method: "PATCH", body: JSON.stringify(table) }),
  deleteTable: (id: number) => http<{ ok: true }>(`/tables/${id}`, { method: "DELETE" }),
  checkoutTable: (id: number) => http<TableRecord>(`/tables/${id}/departure`, { method: "POST" }),
  updateTableCleanliness: (id: number, cleanliness: TableRecord["cleanliness"]) =>
    http<TableRecord>(`/tables/${id}/cleanliness`, {
      method: "PATCH",
      body: JSON.stringify({ cleanliness }),
    }),
  updateTableOperationalStatus: (id: number, status: "libre" | "occupee" | "en_nettoyage") =>
    http<TableRecord>(`/tables/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  uploadProductImage: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return http<{ filename: string; url: string }>("/products/upload-image", {
      method: "POST",
      body: form,
    }).then((result) => ({ ...result, url: normalizeProduct({ image: result.url }).image }));
  },
  createProduct: async (product: ProductInput) =>
    normalizeProduct(
      await http<mock.Product>("/products", { method: "POST", body: JSON.stringify(product) }),
    ),
  updateProduct: async (id: string, product: Partial<ProductInput>) =>
    normalizeProduct(
      await http<mock.Product>(`/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(product),
      }),
    ),
  deleteProduct: (id: string) => http<{ ok: true }>(`/products/${id}`, { method: "DELETE" }),
  listComplaints: (manager: boolean) =>
    http<ComplaintRecord[]>(manager ? "/complaints" : "/complaints/mine"),
  createComplaint: (
    description: string,
    resource: { reservationId?: number; orderId?: number; reason: string },
  ) => http("/complaints", { method: "POST", body: JSON.stringify({ description, ...resource }) }),
  sendGuestComplaint: (reference: string, code: string, description: string, reason: string) =>
    http("/complaints/guest", {
      method: "POST",
      body: JSON.stringify({ reference, code, description, reason }),
    }),
  guestComplaints: (reference: string, code: string) =>
    http<ComplaintRecord[]>("/complaints/guest/history", {
      method: "POST",
      body: JSON.stringify({ reference, code }),
    }),
  sendGuestOrderComplaint: (tracking: GuestOrderTracking, description: string, reason: string) =>
    http("/complaints/guest/order", {
      method: "POST",
      body: JSON.stringify({
        guestName: tracking.guestName,
        trackingToken: tracking.trackingToken,
        description,
        reason,
      }),
    }),
  guestOrderComplaints: (tracking: GuestOrderTracking) =>
    http<ComplaintRecord[]>("/complaints/guest/order/history", {
      method: "POST",
      body: JSON.stringify({
        guestName: tracking.guestName,
        trackingToken: tracking.trackingToken,
      }),
    }),
  guestReceipts: (tracking: GuestOrderTracking) =>
    http<
      Array<{
        id: number;
        amount: number;
        tip: number;
        createdAt: string;
        recordedByName?: string | null;
        method?: string;
      }>
    >("/orders/guest/receipts", {
      method: "POST",
      body: JSON.stringify({
        guestName: tracking.guestName,
        trackingToken: tracking.trackingToken,
      }),
    }),
  downloadGuestReceipt: (tracking: GuestOrderTracking, paymentId: number) =>
    downloadPdf("/orders/guest/receipt/pdf", paymentId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestName: tracking.guestName,
        trackingToken: tracking.trackingToken,
        paymentId,
      }),
    }),
  downloadReceipt: (orderId: number, paymentId: number) =>
    downloadPdf(`/orders/${orderId}/receipts/${paymentId}/pdf`, paymentId),
  customerComplaintReply: (
    id: number,
    response: string,
    booking?: { reference: string; code: string },
    order?: GuestOrderTracking,
  ) =>
    http(
      booking
        ? `/complaints/guest/${id}/replies`
        : order
          ? `/complaints/guest/order/${id}/replies`
          : `/complaints/${id}/replies`,
      {
        method: "POST",
        body: JSON.stringify({
          response,
          ...(booking
            ? booking
            : order
              ? { guestName: order.guestName, trackingToken: order.trackingToken }
              : {}),
        }),
      },
    ),
  replyComplaint: (id: number, response: string) =>
    http("/complaints/" + id, { method: "PATCH", body: JSON.stringify({ response }) }),
  notificationCount: (manager: boolean) =>
    http<{ count: number }>((manager ? "" : "/client") + "/notifications/unread-count"),
  readAllNotifications: (manager: boolean) =>
    http((manager ? "" : "/client") + "/notifications/read-all", { method: "PATCH" }),
  getBaristaNotifications: () => http<NotificationRecord[]>("/barista/notifications"),
  baristaNotificationCount: () => http<{ count: number }>("/barista/notifications/unread-count"),
  readAllBaristaNotifications: () => http("/barista/notifications/read-all", { method: "PATCH" }),
  getNotifications: () => http<NotificationRecord[]>("/notifications"),
  getMyNotifications: () => http<NotificationRecord[]>("/client/notifications"),
  markMyNotificationRead: (id: number) =>
    http<NotificationRecord>(`/client/notifications/${id}/read`, { method: "PATCH" }),
  markNotificationRead: (id: number) =>
    http<NotificationRecord>(`/notifications/${id}/read`, { method: "PATCH" }),
  getReservations: () => http<ReservationRecord[]>("/reservations"),
  getMyReservations: () => http<ReservationRecord[]>("/client/reservations"),
  cancelMyReservation: (id: number) =>
    http<ReservationRecord>(`/client/reservations/${id}/cancel`, { method: "PATCH" }),
  claimReservation: (claim: { visitorName: string; code: string }) =>
    http<ReservationRecord>("/client/reservations/claim", {
      method: "POST",
      body: JSON.stringify(claim),
    }),
  verifyGuestReservation: (claim: { visitorName: string; code: string }) =>
    http<{
      reference: string;
      startsAt: string;
      partySize: number;
      tableId: number;
      status: ReservationRecord["status"];
    }>("/reservations/guest/verify", { method: "POST", body: JSON.stringify(claim) }),
  getAvailability: (startsAt: string, partySize: number) =>
    http<TableRecord[]>(
      `/reservations/availability?startsAt=${encodeURIComponent(startsAt)}&partySize=${partySize}`,
      { cache: "no-store" },
    ),
  reservationConfig: () => http<{ emailVerificationRequired: boolean }>("/reservations/config"),
  requestGuestEmail: (email: string) =>
    http<{ ok: true }>("/reservations/guest/email/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  verifyGuestEmail: (email: string, code: string) =>
    http<{ proof: string }>("/reservations/guest/email/verify", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),
  findGuestReference: (reference: string, code: string) =>
    http<{
      reference: string;
      startsAt: string;
      partySize: number;
      tableId: number;
      status: string;
    }>("/reservations/guest/reference", {
      method: "POST",
      body: JSON.stringify({ reference, code }),
    }),
  cancelGuestReference: (reference: string, code: string) =>
    http<{ status: string }>("/reservations/guest/cancel", {
      method: "POST",
      body: JSON.stringify({ reference, code }),
    }),
  createReservation: (reservation: {
    visitorName: string;
    email: string;
    phone?: string;
    emailProof?: string;
    startsAt: string;
    partySize: number;
    tableId: number;
  }) =>
    http<ReservationRecord>("/reservations", { method: "POST", body: JSON.stringify(reservation) }),
  confirmReservation: (id: number) =>
    http<ReservationRecord>(`/reservations/${id}/confirm`, { method: "PATCH" }),
  refuseReservation: (id: number) =>
    http<ReservationRecord>(`/reservations/${id}/refuse`, { method: "PATCH" }),
  kitchen: () =>
    http<
      Array<
        Pick<OrderRecord, "id" | "reference" | "status" | "createdAt" | "tableId"> & {
          customerName: string;
          tableNumber: number;
          items: Array<{ productId: string; productName: string; quantity: number }>;
        }
      >
    >("/orders/kitchen"),
  adminUsers: (after = 0) =>
    http<Array<AuthUser & { active: boolean }>>("/admin/users?after=" + after),
  createStaff: (body: { name: string; email: string; password: string; role: string }) =>
    http("/admin/users", { method: "POST", body: JSON.stringify(body) }),
  setAccess: (id: number, body: { active?: boolean; role?: string }) =>
    http("/admin/users/" + id, { method: "PATCH", body: JSON.stringify(body) }),
  getOrders: () => http<OrderRecord[]>("/orders"),
  getRevenue: (date: string, shift: "jour" | "matin" | "nuit") =>
    http<{
      day: string;
      shift: string;
      begin: string;
      end: string;
      received: number;
      refunded: number;
      net: number;
      payments: number;
      refunds: number;
    }>(`/orders/revenue?date=${encodeURIComponent(date)}&shift=${shift}`),
  getOrderReceipt: (id: number) =>
    http<{
      reference: string;
      createdAt: string;
      total: number;
      paidAmount: number;
      remaining: number;
      paymentStatus: string;
      items: Array<{ name: string; quantity: number; unitPrice: number; total: number }>;
      payments: Array<{
        id: number;
        kind: "payment" | "refund";
        method: string;
        amount: number;
        tip: number;
        createdAt: string;
        recordedByName?: string | null;
        cashReceived?: number | null;
        cashChange?: number | null;
      }>;
      disclaimer: string;
    }>(`/orders/${id}/receipt`),
  getMyOrders: () => http<OrderRecord[]>("/client/orders"),
  getMyLoyalty: () => http<LoyaltySummary>("/loyalty/me"),
  lookupClientPoints: (email: string) =>
    http<{ clientId: number; clientName: string; email: string; points: number }>(
      `/loyalty/clients/points?email=${encodeURIComponent(email)}`,
    ),
  awardLoyaltyPoints: (email: string, points: number, requestKey: string) =>
    http<{ clientId: number; clientName: string; points: number; alreadyProcessed: boolean }>(
      "/loyalty/clients/points",
      { method: "POST", body: JSON.stringify({ email, points, requestKey }) },
    ),
  redeemReward: (id: number) =>
    http<{ points: number }>(`/loyalty/me/rewards/${id}/redeem`, { method: "POST" }),
  getRewards: () =>
    http<
      Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>
    >("/loyalty/rewards"),
  createReward: (reward: { name: string; description: string; pointsCost: number }) =>
    http<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>(
      "/loyalty/rewards",
      { method: "POST", body: JSON.stringify(reward) },
    ),
  updateReward: (
    id: number,
    reward: Partial<{ name: string; description: string; pointsCost: number; active: boolean }>,
  ) => http(`/loyalty/rewards/${id}`, { method: "PATCH", body: JSON.stringify(reward) }),
  deleteReward: (id: number) => http<{ ok: true }>(`/loyalty/rewards/${id}`, { method: "DELETE" }),
  getLoyaltySettings: () => http<{ pointsPerDt: number }>("/loyalty/settings"),
  updateLoyaltySettings: (pointsPerDt: number) =>
    http("/loyalty/settings", { method: "PATCH", body: JSON.stringify({ pointsPerDt }) }),
  createGuestOrder: (order: {
    guestName: string;
    tableId: number;
    requestKey: string;
    tableCode?: string;
    items: Array<{ productId: string; quantity: number; option?: DrinkOption }>;
  }) => http<OrderSubmission>("/orders/guest", { method: "POST", body: JSON.stringify(order) }),
  trackGuestOrder: (tracking: GuestOrderTracking) =>
    http<GuestOrderStatus>("/orders/guest/track", {
      method: "POST",
      body: JSON.stringify(tracking),
    }),
  createOrder: (order: {
    tableId: number;
    requestKey: string;
    tableCode?: string;
    items: Array<{ productId: string; quantity: number; option?: DrinkOption }>;
  }) => http<OrderSubmission>("/orders", { method: "POST", body: JSON.stringify(order) }),
  requestPresence: (tableId: number, email: string, name: string, secret: string) =>
    http<{ id: number; status: string }>("/orders/table-access/presence", {
      method: "POST",
      body: JSON.stringify({ tableId, email, name, secret }),
    }),
  presenceStatus: (secret: string) =>
    http<{ id: number; status: string; tableId: number }>("/orders/table-access/presence/status", {
      method: "POST",
      body: JSON.stringify({ secret }),
    }),
  pendingPresence: () =>
    http<
      Array<{
        id: number;
        tableId: number;
        tableNumber: number;
        customerName: string;
        email: string;
        createdAt: string;
      }>
    >("/orders/table-access/presence/pending"),
  decidePresence: (id: number, accept: boolean) =>
    http<{ status: string }>(`/orders/table-access/presence/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ accept }),
    }),
  requestTableEmail: (tableId: number, email: string) =>
    http<{ ok: true }>("/orders/table-access/email/request", {
      method: "POST",
      body: JSON.stringify({ tableId, email }),
    }),
  verifyTableEmail: (tableId: number, email: string, code: string) =>
    http<{ tableId: number }>("/orders/table-access/email/verify", {
      method: "POST",
      body: JSON.stringify({ tableId, email, code }),
    }),
  activateClientTable: (tableId: number) =>
    http<{ tableId: number }>("/orders/table-access/client", {
      method: "POST",
      body: JSON.stringify({ tableId }),
    }),
  currentTable: () => http<{ tableId: number | null }>("/orders/table-access"),
  staffApprovals: () => http<OrderApproval[]>("/orders/approvals/staff"),
  issueApprovalCode: (id: number) =>
    http<{ code: string }>(`/orders/approvals/${id}/code`, { method: "POST" }),
  confirmApprovalCode: (id: number, code: string) =>
    http<{ approval: OrderApproval }>(`/orders/approvals/${id}/confirm`, {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  cancelApproval: (id: number) =>
    http<{ approval: OrderApproval }>(`/orders/approvals/${id}/cancel`, { method: "POST" }),
  managerApprovals: () => http<OrderApproval[]>("/orders/approvals"),
  myApprovals: () => http<OrderApproval[]>("/orders/approvals/mine"),
  guestApproval: () => http<{ approval: OrderApproval | null }>("/orders/approvals/guest"),
  decideApproval: (id: number, accept: boolean, reason?: string) =>
    http<{ approval: OrderApproval }>(`/orders/approvals/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ accept, reason }),
    }),
  createStaffOrder: (order: {
    tableId: number;
    requestKey: string;
    largeOrderReason: string;
    items: Array<{ productId: string; quantity: number }>;
  }) => http<OrderSubmission>("/orders", { method: "POST", body: JSON.stringify(order) }),
  tablePerformance: (from: string, to: string) =>
    http<
      Array<{
        tableNumber: number;
        bookings: number;
        bookedGuests: number;
        orders: number;
        revenue: number;
        receipts: number;
        refunds: number;
        netReceipts: number;
        tips: number;
        averageBasket: number | null;
        costOfGoods: number | null;
        grossProfit: number | null;
        occupancyMinutes: number;
        occupancyRate: number;
        averageOccupationMinutes: number | null;
      }>
    >("/orders/table-performance?" + new URLSearchParams({ from, to })),
  managedProducts: () =>
    http<Array<mock.Product & { costPrice: number | null }>>("/products/managed"),
  requestTpePayment: (orderId: number, method: "CASH" | "CARD_TPE", tip: number) =>
    http<{
      id: number;
      reference: string;
      method: "CASH" | "CARD_TPE";
      initialAmount: number;
      tipAmount: number;
      totalAmount: number;
      status: string;
    }>("/payments/request", { method: "POST", body: JSON.stringify({ orderId, method, tip }) }),
  requestGuestPayment: (tracking: GuestOrderTracking, method: "CASH" | "CARD_TPE", tip: number) =>
    http<{ reference: string; method: string; totalAmount: number; status: string }>(
      "/payments/guest/request",
      {
        method: "POST",
        body: JSON.stringify({
          guestName: tracking.guestName,
          trackingToken: tracking.trackingToken,
          method,
          tip,
        }),
      },
    ),
  getPendingTpePayments: () =>
    http<
      Array<{
        id: number;
        reference: string;
        orderId: number;
        orderReference: string;
        tableId: number;
        tableNumber: number;
        method: "CASH" | "CARD_TPE";
        initialAmount: number;
        discountAmount: number;
        tipAmount: number;
        totalAmount: number;
        status: string;
        createdAt: string;
      }>
    >("/payments/pending"),
  confirmTpePayment: (id: number, tpeReference?: string, cashReceived?: number) =>
    http<{ status: string; orderId: number; receiptId?: number; tpeReference?: string | null }>(
      `/payments/${id}/confirm`,
      {
        method: "POST",
        body: JSON.stringify({
          ...(tpeReference?.trim() ? { tpeReference: tpeReference.trim() } : {}),
          ...(cashReceived === undefined ? {} : { cashReceived }),
        }),
      },
    ),
  failTpePayment: (id: number, status: "FAILED" | "CANCELLED" = "FAILED") =>
    http<{ status: string; orderId: number }>(`/payments/${id}/fail`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),
  receiptPdfUrl: (id: number, paymentId: number) =>
    API_URL + "/orders/" + id + "/receipts/" + paymentId + "/pdf",
  recordOrderPayment: (
    id: number,
    method: "especes" | "carte_sur_place",
    amount: number | undefined,
    requestKey: string,
    tip = 0,
    cashReceived?: number,
  ) =>
    http<{
      orderId: number;
      status: mock.OrderStatus;
      paymentStatus: "partiel" | "paye";
      total: number;
      amount: number;
      remaining: number;
      receiptId: number;
    }>(`/orders/${id}/payments`, {
      method: "POST",
      body: JSON.stringify({
        method,
        requestKey,
        tip,
        ...(cashReceived === undefined ? {} : { cashReceived }),
        ...(amount !== undefined ? { amount } : {}),
      }),
    }),
  updateOrderStatus: (id: number, status: mock.OrderStatus) =>
    http<OrderRecord>(`/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  getCoffeeFlavors: () => http<CoffeeFlavor[]>("/coffee-flavors"),
  getManagedCoffeeFlavors: () => http<CoffeeFlavor[]>("/coffee-flavors/managed"),
  saveCoffeeFlavor: (input: CoffeeFlavorInput, id?: number) =>
    http<CoffeeFlavor>(id === undefined ? "/coffee-flavors" : `/coffee-flavors/${id}`, {
      method: id === undefined ? "POST" : "PATCH",
      body: JSON.stringify(input),
    }),
  getProducts: async () => (await http<mock.Product[]>("/products")).map(normalizeProduct),
  updateReservation: (
    id: number,
    reservation: Partial<{
      visitorName: string;
      email: string;
      startsAt: string;
      partySize: number;
      tableId: number;
      durationMinutes: number;
    }>,
  ) =>
    http<ReservationRecord>(`/reservations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(reservation),
    }),
  cancelReservation: (id: number) =>
    http<ReservationRecord>(`/reservations/${id}/cancel`, { method: "PATCH" }),
  completeReservation: (id: number) =>
    http<ReservationRecord>(`/reservations/${id}/complete`, { method: "PATCH" }),
};

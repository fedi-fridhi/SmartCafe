// Couche API du projet SmartCafé — produits, tables, réservations et commandes sur NestJS/MySQL.
import * as mock from "@/data/mock";

// Local network support: mobile visitors use the PC LAN IP instead of their own localhost.
// In deployment, explicitly configure VITE_API_URL (same-origin proxy is preferred).
const API_URL = import.meta.env["VITE_API_URL"] ||
  (typeof window !== "undefined" && window.location.port !== "8080"
    ? "/api" // Same-origin behind the Terraform L5 Nginx reverse proxy
    : `http://${typeof window === "undefined" ? "localhost" : window.location.hostname}:3000/api`);
const apiOrigin = new URL(API_URL, typeof window === 'undefined' ? 'http://localhost' : window.location.origin).origin;
function normalizeProduct<T extends { image: string }>(product: T): T {
  let image = product.image || "";
  if (/^https?:\/\/(localhost|127\.0\.0\.1):3000\//i.test(image)) {
    image = image.replace(/^https?:\/\/(localhost|127\.0\.0\.1):3000/i, apiOrigin);
  } else if (image.startsWith("/images/")) {
    image = `${apiOrigin}${image}`;
  }
  return { ...product, image };
}


async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...(init?.body instanceof FormData ? {} : { headers: { "Content-Type": "application/json" } }),
      credentials: "include",
      signal: AbortSignal.timeout(8000),
      ...init,
    });
  } catch {
    throw new Error("Le service est momentanément indisponible. Réessayez dans quelques instants.");
  }
  if (!res.ok) {
    const payload = await res.json().catch(() => null) as { message?: string | string[] } | null;
    const reason = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
    throw new Error(res.status >= 500 ? "Une difficulté technique est survenue. Réessayez plus tard." : (reason || (res.status === 401 ? "Veuillez vous connecter pour continuer." : "Cette opération n’a pas pu aboutir.")));
  }
  return res.json() as Promise<T>;
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: mock.Role;
}

export type RegistrationResult = AuthUser | {verificationRequired: true};

export interface ServerAccount {
  id: number;
  email: string;
  name: string;
  role: "serveur";
  active: boolean;
  createdAt: string;
}
export type DrinkOption = 'standard' | 'lait_avoine' | 'caramel' | 'chocolat';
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
  tableShape: 'ronde' | 'rectangulaire';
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
  rewards: Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>;
  transactions: Array<{ id: number; pointsDelta: number; reason: string; createdAt: string }>;
}
export interface ComplaintRecord {
  id: number; subject: string; description: string; status: string; response: string | null;
  createdAt: string; respondedAt: string | null;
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
  paidAmount?: number;
  total: number;
  items: Array<{ productId: string; productName: string; unitPrice: number; quantity: number; lineTotal: number }>;
  createdAt: string;
}


export interface GuestOrderTracking {
  reference?: string; // reçu informatif, non nécessaire pour la vérification
  trackingToken: string;
  guestName: string;
}
export interface GuestOrderStatus {
  reference: string;
  guestName?: string | null;
  status: mock.OrderStatus;
  paymentStatus: OrderRecord['paymentStatus'];
  total: number;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; unitPrice: number }>;
}

export const api = {
  socketOrigin: () => apiOrigin,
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
  requestEmailCode: (email: string, password: string) => http<{ok:true}>("/auth/email/request", {method:"POST",body:JSON.stringify({email,password})}),
  verifyEmailCode: (email: string, password: string, code: string) => http<{ok:true}>("/auth/email/verify", {method:"POST",body:JSON.stringify({email,password,code})}),
  getCurrentUser: () => http<AuthUser>("/auth/me"),
  logout: () => http<{ ok: true }>("/auth/logout", { method: "POST" }),
  getServerAccounts: () => http<ServerAccount[]>("/users"),
  createServerAccount: (account: { name: string; email: string; password: string }) =>
    http<ServerAccount>("/users", { method: "POST", body: JSON.stringify(account) }),
  updateServerAccount: (id: number, account: Partial<{ name: string; email: string; password: string }>) =>
    http<ServerAccount>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(account) }),
  deleteServerAccount: (id: number) => http<{ ok: true }>(`/users/${id}`, { method: "DELETE" }),
  getTables: () => http<TableRecord[]>("/tables"),
  createTable: (table: { tableNumber: number; capacity: number; zone: string }) =>
    http<TableRecord>("/tables", { method: "POST", body: JSON.stringify(table) }),
  updateTable: (id: number, table: Partial<{ tableNumber: number; capacity: number; zone: string; status: TableRecord["status"]; layoutX: number; layoutY: number; tableShape: TableRecord['tableShape'] }>) =>
    http<TableRecord>(`/tables/${id}`, { method: "PATCH", body: JSON.stringify(table) }),
  deleteTable: (id: number) => http<{ ok: true }>(`/tables/${id}`, { method: "DELETE" }),
  checkoutTable: (id: number) => http<TableRecord>(`/tables/${id}/departure`, { method: 'POST' }),
  updateTableCleanliness: (id: number, cleanliness: TableRecord['cleanliness']) =>
    http<TableRecord>(`/tables/${id}/cleanliness`, { method: 'PATCH', body: JSON.stringify({ cleanliness }) }),
  updateTableOperationalStatus: (id: number, status: "libre" | "occupee" | "en_nettoyage") =>
    http<TableRecord>(`/tables/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  uploadProductImage: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return http<{ filename: string; url: string }>("/products/upload-image", { method: "POST", body: form }).then(result => ({ ...result, url: normalizeProduct({image: result.url}).image }));
  },
  createProduct: async (product: ProductInput) => normalizeProduct(await http<mock.Product>("/products", { method: "POST", body: JSON.stringify(product) })),
  updateProduct: async (id: string, product: Partial<ProductInput>) =>
    normalizeProduct(await http<mock.Product>(`/products/${id}`, { method: "PATCH", body: JSON.stringify(product) })),
  deleteProduct: (id: string) => http<{ ok: true }>(`/products/${id}`, { method: "DELETE" }),
  listComplaints: (manager: boolean) => http<ComplaintRecord[]>(manager ? '/complaints' : '/complaints/mine'),
  createComplaint: (subject: string, description: string) => http('/complaints', {method:'POST',body:JSON.stringify({subject,description})}),
  sendGuestComplaint: (reference:string, code:string, subject:string, description:string) => http('/complaints/guest',{method:'POST',body:JSON.stringify({reference,code,subject,description})}),
  guestComplaints: (reference:string, code:string) => http<ComplaintRecord[]>('/complaints/guest/history',{method:'POST',body:JSON.stringify({reference,code})}),
  replyComplaint: (id:number, status:string, response?:string) => http('/complaints/'+id,{method:'PATCH',body:JSON.stringify({status,response})}),
  notificationCount: (manager:boolean) => http<{count:number}>((manager ? '' : '/client')+'/notifications/unread-count'),
  readAllNotifications: (manager:boolean) => http((manager ? '' : '/client')+'/notifications/read-all',{method:'PATCH'}),
  baristaNotificationCount: () => http<{count:number}>('/barista/notifications/unread-count'),
  readAllBaristaNotifications: () => http('/barista/notifications/read-all', { method: 'PATCH' }),
  getNotifications: () => http<NotificationRecord[]>("/notifications"),
  getMyNotifications: () => http<NotificationRecord[]>("/client/notifications"),
  markMyNotificationRead: (id: number) => http<NotificationRecord>(`/client/notifications/${id}/read`, { method: 'PATCH' }),
  markNotificationRead: (id: number) => http<NotificationRecord>(`/notifications/${id}/read`, { method: "PATCH" }),
  getReservations: () => http<ReservationRecord[]>("/reservations"),
  getMyReservations: () => http<ReservationRecord[]>("/client/reservations"),
  cancelMyReservation: (id: number) => http<ReservationRecord>(`/client/reservations/${id}/cancel`, { method: "PATCH" }),
  claimReservation: (claim: { visitorName: string; code: string }) =>
    http<ReservationRecord>("/client/reservations/claim", { method: "POST", body: JSON.stringify(claim) }),
  verifyGuestReservation: (claim: { visitorName: string; code: string }) =>
    http<{reference: string; startsAt: string; partySize: number; tableId: number; status: ReservationRecord['status']}>('/reservations/guest/verify', { method: 'POST', body: JSON.stringify(claim) }),
  getAvailability: (startsAt: string, partySize: number) =>
    http<TableRecord[]>(`/reservations/availability?startsAt=${encodeURIComponent(startsAt)}&partySize=${partySize}`),
  reservationConfig: () => http<{emailVerificationRequired:boolean}>("/reservations/config"),
  requestGuestEmail: (email:string) => http<{ok:true}>("/reservations/guest/email/request",{method:"POST",body:JSON.stringify({email})}),
  verifyGuestEmail: (email:string,code:string) => http<{proof:string}>("/reservations/guest/email/verify",{method:"POST",body:JSON.stringify({email,code})}),
  findGuestReference: (reference:string,code:string) => http<{reference:string;startsAt:string;partySize:number;tableId:number;status:string}>("/reservations/guest/reference",{method:"POST",body:JSON.stringify({reference,code})}),
  cancelGuestReference: (reference:string,code:string) => http<{status:string}>("/reservations/guest/cancel",{method:"POST",body:JSON.stringify({reference,code})}),
  createReservation: (reservation: { visitorName: string; email: string; phone?:string; emailProof?:string; startsAt: string; partySize: number; tableId: number }) =>
    http<ReservationRecord>("/reservations", { method: "POST", body: JSON.stringify(reservation) }),
  confirmReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/confirm`, { method: "PATCH" }),
  refuseReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/refuse`, { method: "PATCH" }),
  kitchen: () => http<Array<Pick<OrderRecord,'id'|'reference'|'status'|'createdAt'|'tableId'> & {items:Array<{productId:string;productName:string;quantity:number}>}>>('/orders/kitchen'),
  adminUsers: (after=0) => http<Array<AuthUser & {active:boolean}>>('/admin/users?after='+after),
  createStaff: (body:{name:string;email:string;password:string;role:string})=>http('/admin/users',{method:'POST',body:JSON.stringify(body)}),
  setAccess: (id:number,body:{active?:boolean;role?:string})=>http('/admin/users/'+id,{method:'PATCH',body:JSON.stringify(body)}),
  getOrders: () => http<OrderRecord[]>("/orders"),
  getRevenue: (date: string, shift: 'jour' | 'matin' | 'nuit') =>
    http<{day: string; shift: string; begin: string; end: string; received: number; refunded: number; net: number; payments: number; refunds: number}>(`/orders/revenue?date=${encodeURIComponent(date)}&shift=${shift}`),
  getOrderReceipt: (id: number) => http<{reference: string; createdAt: string; total: number; paidAmount: number; remaining: number; paymentStatus: string; items: Array<{name: string; quantity: number; unitPrice: number; total: number}>; payments: Array<{id: number; kind: 'payment'|'refund'; method: string; amount: number; tip:number; createdAt: string}>; disclaimer: string}>(`/orders/${id}/receipt`),
  getMyOrders: () => http<OrderRecord[]>("/client/orders"),
  getMyLoyalty: () => http<LoyaltySummary>("/loyalty/me"),
  lookupClientPoints: (email: string) =>
    http<{clientId: number; clientName: string; email: string; points: number}>(`/loyalty/clients/points?email=${encodeURIComponent(email)}`),
  awardLoyaltyPoints: (email: string, points: number, requestKey: string) =>
    http<{clientId: number; clientName: string; points: number; alreadyProcessed: boolean}>("/loyalty/clients/points", { method: "POST", body: JSON.stringify({ email, points, requestKey }) }),
  redeemReward: (id: number) => http<{ points: number }>(`/loyalty/me/rewards/${id}/redeem`, { method: "POST" }),
  getRewards: () => http<Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>>("/loyalty/rewards"),
  updateReward: (id: number, reward: Partial<{ name: string; description: string; pointsCost: number; active: boolean }>) =>
    http(`/loyalty/rewards/${id}`, { method: "PATCH", body: JSON.stringify(reward) }),
  deleteReward: (id: number) => http<{ ok: true }>(`/loyalty/rewards/${id}`, { method: "DELETE" }),
  getLoyaltySettings: () => http<{ pointsPerDt: number }>("/loyalty/settings"),
  updateLoyaltySettings: (pointsPerDt: number) =>
    http("/loyalty/settings", { method: "PATCH", body: JSON.stringify({ pointsPerDt }) }),
  createGuestOrder: (order: { guestName: string; tableId: number; items: Array<{ productId: string; quantity: number; option?: DrinkOption }> }) =>
    http<OrderRecord & { trackingToken: string }>('/orders/guest', { method: 'POST', body: JSON.stringify(order) }),
  trackGuestOrder: (tracking: GuestOrderTracking) =>
    http<GuestOrderStatus>('/orders/guest/track', { method: 'POST', body: JSON.stringify(tracking) }),
  createOrder: (order: { tableId: number; items: Array<{ productId: string; quantity: number; option?: DrinkOption }> }) =>
    http<OrderRecord>("/orders", { method: "POST", body: JSON.stringify(order) }),
  tablePerformance: (from:string,to:string) => http<Array<{tableNumber:number; bookings:number; bookedGuests:number; orders:number; revenue:number; tips:number; averageBasket:number|null; costOfGoods:number|null; grossProfit:number|null; occupancyMinutes:number; occupancyRate:number; averageOccupationMinutes:number|null}>>('/orders/table-performance?'+new URLSearchParams({from,to})),
  managedProducts: () => http<Array<mock.Product & {costPrice:number|null}>>('/products/managed'),
  requestTpePayment: (orderId: number, method: 'CASH' | 'CARD_TPE', tip: number) =>
    http<{ id: number; reference: string; method: 'CASH' | 'CARD_TPE'; initialAmount: number; tipAmount: number; totalAmount: number; status: string }>('/payments/request', { method: 'POST', body: JSON.stringify({ orderId, method, tip }) }),
  getPendingTpePayments: () =>
    http<Array<{ id: number; reference: string; orderId: number; orderReference: string; tableId: number; tableNumber: number; method: 'CASH' | 'CARD_TPE'; initialAmount: number; discountAmount: number; tipAmount: number; totalAmount: number; status: string; createdAt: string }>>('/payments/pending'),
  confirmTpePayment: (id: number, tpeReference?: string) =>
    http<{ status: string; orderId: number; receiptId?: number; tpeReference?: string | null }>(`/payments/${id}/confirm`, { method: 'POST', body: JSON.stringify(tpeReference?.trim() ? { tpeReference: tpeReference.trim() } : {}) }),
  failTpePayment: (id: number, status: 'FAILED' | 'CANCELLED' = 'FAILED') =>
    http<{ status: string; orderId: number }>(`/payments/${id}/fail`, { method: 'POST', body: JSON.stringify({ status }) }),
  receiptPdfUrl: (id:number, paymentId:number) => API_URL+'/orders/'+id+'/receipts/'+paymentId+'/pdf',
  recordOrderPayment: (id: number, method: 'especes' | 'carte_sur_place', amount: number | undefined, requestKey: string, tip = 0) =>
    http<{ orderId: number; status: mock.OrderStatus; paymentStatus: 'partiel' | 'paye'; total: number; amount: number; remaining: number; receiptId: number }>(`/orders/${id}/payments`, { method: 'POST', body: JSON.stringify({ method, requestKey, tip, ...(amount !== undefined ? { amount } : {}) }) }),
  updateOrderStatus: (id: number, status: mock.OrderStatus) =>
    http<OrderRecord>(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getProducts: async () => (await http<mock.Product[]>("/products")).map(normalizeProduct),
  updateReservation: (id: number, reservation: Partial<{ visitorName: string; email: string; startsAt: string; partySize: number; tableId: number; durationMinutes: number }>) =>
    http<ReservationRecord>(`/reservations/${id}`, { method: "PATCH", body: JSON.stringify(reservation) }),
  cancelReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/cancel`, { method: "PATCH" }),
  completeReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/complete`, { method: "PATCH" }),
};

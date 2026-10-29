// Couche d'accès API — adaptable au backend NestJS existant.
// Produits, tables et réservations utilisent NestJS. Les commandes restent hors périmètre.
import * as mock from "@/data/mock";

const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:3000/api";
const USE_MOCK_PRODUCTS = false;

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal: AbortSignal.timeout(8000),
      ...init,
    });
  } catch {
    throw new Error("réseau (NestJS injoignable)");
  }
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json() as Promise<T>;
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "gerant" | "serveur" | "client";
}

export interface ServerAccount {
  id: number;
  email: string;
  name: string;
  role: "serveur";
  active: boolean;
  createdAt: string;
}
export interface ProductInput {
  name: string;
  description: string;
  price: number;
  category: mock.Category;
  image: string;
  bestseller?: boolean;
  available?: boolean;
}

export interface TableRecord {
  id: number;
  tableNumber: number;
  capacity: number;
  zone: string;
  status: "libre" | "occupee" | "en_nettoyage" | "reservee" | "indisponible";
}

export interface ReservationRecord {
  id: number;
  reference: string;
  visitorName: string;
  email: string;
  phone: string;
  startsAt: string;
  durationMinutes: number;
  partySize: number;
  tableId: number;
  status: "en_attente" | "confirmee" | "refusee" | "annulee" | "terminee";
  clientId: number | null;
}
export interface OrderRecord {
  id: number;
  reference: string;
  tableId: number;
  status: mock.OrderStatus;
  total: number;
  items: Array<{ productId: string; productName: string; unitPrice: number; quantity: number; lineTotal: number }>;
  createdAt: string;
}

const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 150));

export const api = {
  login: (email: string, password: string) =>
    http<AuthUser>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  registerClient: (account: { name: string; email: string; password: string }) =>
    http<AuthUser>("/auth/register", {
      method: "POST",
      body: JSON.stringify(account),
    }),
  getCurrentUser: () => http<AuthUser>("/auth/me"),
  logout: () => http<{ ok: true }>("/auth/logout", { method: "POST" }),
  getServerAccounts: () => http<ServerAccount[]>("/users"),
  createServerAccount: (account: { name: string; email: string; password: string }) =>
    http<ServerAccount>("/users", { method: "POST", body: JSON.stringify(account) }),
  updateServerAccount: (id: number, account: Partial<{ name: string; email: string; password: string }>) =>
    http<ServerAccount>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(account) }),
  setServerAccountActive: (id: number, active: boolean) =>
    http<{ ok: true }>(`/users/${id}/${active ? "reactivate" : "deactivate"}`, { method: "PATCH" }),
  getTables: () => http<TableRecord[]>("/tables"),
  createTable: (table: { tableNumber: number; capacity: number; zone: string }) =>
    http<TableRecord>("/tables", { method: "POST", body: JSON.stringify(table) }),
  updateTable: (id: number, table: Partial<{ tableNumber: number; capacity: number; zone: string; status: TableRecord["status"] }>) =>
    http<TableRecord>(`/tables/${id}`, { method: "PATCH", body: JSON.stringify(table) }),
  updateTableOperationalStatus: (id: number, status: "libre" | "occupee" | "en_nettoyage") =>
    http<TableRecord>(`/tables/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deactivateTable: (id: number) => http<{ ok: true }>(`/tables/${id}/deactivate`, { method: "PATCH" }),
  createProduct: (product: ProductInput) => http<mock.Product>("/products", { method: "POST", body: JSON.stringify(product) }),
  updateProduct: (id: string, product: Partial<ProductInput>) =>
    http<mock.Product>(`/products/${id}`, { method: "PATCH", body: JSON.stringify(product) }),
  deactivateProduct: (id: string) => http<{ ok: true }>(`/products/${id}/deactivate`, { method: "PATCH" }),
  getReservations: () => http<ReservationRecord[]>("/reservations"),
  getMyReservations: () => http<ReservationRecord[]>("/client/reservations"),
  cancelMyReservation: (id: number) => http<ReservationRecord>(`/client/reservations/${id}/cancel`, { method: "PATCH" }),
  claimReservation: (claim: { reference: string; email: string; phone: string }) =>
    http<ReservationRecord>("/client/reservations/claim", { method: "POST", body: JSON.stringify(claim) }),
  getAvailability: (startsAt: string, partySize: number) =>
    http<TableRecord[]>(`/reservations/availability?startsAt=${encodeURIComponent(startsAt)}&partySize=${partySize}`),
  createReservation: (reservation: { visitorName: string; email: string; phone: string; startsAt: string; partySize: number; tableId: number }) =>
    http<ReservationRecord>("/reservations", { method: "POST", body: JSON.stringify(reservation) }),
  confirmReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/confirm`, { method: "PATCH" }),
  refuseReservation: (id: number) => http<ReservationRecord>(`/reservations/${id}/refuse`, { method: "PATCH" }),
  getOrders: () => http<OrderRecord[]>("/orders"),
  getMyOrders: () => http<OrderRecord[]>("/client/orders"),
  getMyLoyalty: () => http<{ points: number; rewards: Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>; transactions: Array<{ id: number; pointsDelta: number; reason: string; createdAt: string }> }>("/loyalty/me"),
  redeemReward: (id: number) => http<{ points: number }>(`/loyalty/me/rewards/${id}/redeem`, { method: "POST" }),
  getRewards: () => http<Array<{ id: number; name: string; description: string; pointsCost: number; active: boolean }>>("/loyalty/rewards"),
  createReward: (reward: { name: string; description: string; pointsCost: number }) =>
    http("/loyalty/rewards", { method: "POST", body: JSON.stringify(reward) }),
  updateReward: (id: number, reward: Partial<{ name: string; description: string; pointsCost: number; active: boolean }>) =>
    http(`/loyalty/rewards/${id}`, { method: "PATCH", body: JSON.stringify(reward) }),
  deactivateReward: (id: number) => http(`/loyalty/rewards/${id}/deactivate`, { method: "PATCH" }),
  getLoyaltySettings: () => http<{ pointsPerDt: number }>("/loyalty/settings"),
  updateLoyaltySettings: (pointsPerDt: number) =>
    http("/loyalty/settings", { method: "PATCH", body: JSON.stringify({ pointsPerDt }) }),
  createOrder: (order: { tableId: number; items: Array<{ productId: string; quantity: number }> }) =>
    http<OrderRecord>("/orders", { method: "POST", body: JSON.stringify(order) }),
  updateOrderStatus: (id: number, status: mock.OrderStatus) =>
    http<OrderRecord>(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getProducts: () => (USE_MOCK_PRODUCTS ? delay(mock.products) : http<mock.Product[]>("/products")),
  getProduct: (id: string) => {
    if (!USE_MOCK_PRODUCTS) return http<mock.Product>(`/products/${id}`);
    const found = mock.products.find((p) => p.id === id);
    return found ? delay(found) : Promise.reject(new Error("API 404"));
  },
};

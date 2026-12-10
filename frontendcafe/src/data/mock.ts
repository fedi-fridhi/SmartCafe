// Types et libellés partagés — les données de démonstration ont été retirées,
// le catalogue provient désormais exclusivement de l'API NestJS/MySQL.

export type Role = "client" | "serveur" | "gerant" | "admin" | "barista";
export type Category = "cafes" | "boissons" | "patisseries";
export type TableStatus = "libre" | "occupee" | "en_nettoyage" | "reservee" | "indisponible";
export type OrderStatus =
  "en_attente" | "acceptee" | "en_preparation" | "prete" | "servie" | "payee" | "annulee";
export type ReservationStatus =
  "confirmee" | "en_attente" | "refusee" | "annulee" | "terminee" | "arrivee";

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  costPrice?: number | null;
  category: Category;
  image: string;
  bestseller?: boolean;
  available: boolean;
  stockQuantity?: number | null;
}
export interface CafeTable {
  id: string;
  number: number;
  seats: number;
  status: TableStatus;
  cleanliness?: "propre" | "a_nettoyer" | "nettoyage_en_cours";
  zone: string;
  layoutX?: number | null;
  layoutY?: number | null;
  tableShape?: "ronde" | "rectangulaire";
  serverId?: string;
  occupiedSince?: string | null;
}
export interface Reservation {
  id: string;
  reference?: string;
  clientName: string;
  email?: string;
  date: string;
  time: string;
  people: number;
  tableId: string;
  status: ReservationStatus;
}
export interface OrderItem {
  productId: string;
  qty: number;
}
export interface Order {
  id: string;
  tableId?: string;
  clientName: string;
  items: OrderItem[];
  status: OrderStatus;
  paymentStatus?: "non_paye" | "partiel" | "paye" | "rembourse";
  createdAt: string;
}

export const categoryLabels: Record<Category, string> = {
  cafes: "Cafés",
  boissons: "Boissons",
  patisseries: "Pâtisseries",
};
export const roleLabels: Record<Role, string> = {
  admin: "Administrateur",
  barista: "Barista",
  client: "Client",
  serveur: "Serveur",
  gerant: "Gérant",
};
export const tableStatusLabels: Record<TableStatus, string> = {
  libre: "Libre",
  occupee: "Occupée",
  en_nettoyage: "En nettoyage",
  reservee: "Réservée",
  indisponible: "Indisponible",
};
export const orderStatusLabels: Record<OrderStatus, string> = {
  en_attente: "En attente",
  acceptee: "Acceptée",
  en_preparation: "En préparation",
  prete: "Prête à servir",
  annulee: "Annulée",
  servie: "Servie",
  payee: "Payée",
};
export const reservationStatusLabels: Record<ReservationStatus, string> = {
  confirmee: "Confirmée",
  en_attente: "En attente",
  refusee: "Refusée",
  annulee: "Annulée",
  terminee: "Terminée",
  arrivee: "Arrivée",
};

export const timeSlots = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

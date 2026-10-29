// DONNÉES DE DÉMONSTRATION — à remplacer par les réponses de l'API NestJS.
import espresso from "@/assets/espresso.jpg";
import patisserie from "@/assets/patisserie.jpg";
import boisson from "@/assets/boisson.jpg";
import hero from "@/assets/hero.jpg";

export type Role = "client" | "serveur" | "gerant";
export type Category = "cafes" | "boissons" | "patisseries";
export type TableStatus = "libre" | "occupee" | "en_nettoyage" | "reservee" | "indisponible";
export type OrderStatus = "en_attente" | "en_preparation" | "servie" | "payee";
export type ReservationStatus = "confirmee" | "en_attente" | "refusee" | "annulee" | "terminee" | "arrivee";

export interface Product { id: string; name: string; description: string; price: number; category: Category; image: string; bestseller?: boolean; available: boolean; }
export interface CafeTable { id: string; number: number; seats: number; status: TableStatus; zone: string; serverId?: string; }
export interface Reservation { id: string; reference?: string; clientName: string; email?: string; phone?: string; date: string; time: string; people: number; tableId: string; status: ReservationStatus; }
export interface OrderItem { productId: string; qty: number; }
export interface Order { id: string; tableId?: string; clientName: string; items: OrderItem[]; status: OrderStatus; createdAt: string; }
export interface Server { id: string; name: string; active: boolean; }
export interface LoyaltyRule { id: string; label: string; points: number; }
export interface Reward { id: string; name: string; cost: number; }

export const categoryLabels: Record<Category, string> = { cafes: "Cafés", boissons: "Boissons", patisseries: "Pâtisseries" };
export const roleLabels: Record<Role, string> = { client: "Client", serveur: "Serveur", gerant: "Gérant" };
export const tableStatusLabels: Record<TableStatus, string> = { libre: "Libre", occupee: "Occupée", en_nettoyage: "En nettoyage", reservee: "Réservée", indisponible: "Indisponible" };
export const orderStatusLabels: Record<OrderStatus, string> = { en_attente: "En attente", en_preparation: "En préparation", servie: "Servie", payee: "Payée" };
export const reservationStatusLabels: Record<ReservationStatus, string> = { confirmee: "Confirmée", en_attente: "En attente", refusee: "Refusée", annulee: "Annulée", terminee: "Terminée", arrivee: "Arrivée" };

export const products: Product[] = [
  { id: "p1", name: "Espresso signature", description: "Arabica d'Éthiopie, notes de cacao", price: 2.5, category: "cafes", image: espresso, bestseller: true, available: true },
  { id: "p2", name: "Flat white", description: "Double ristretto, lait velouté", price: 4.2, category: "cafes", image: hero, bestseller: true, available: true },
  { id: "p3", name: "Cappuccino", description: "Mousse de lait onctueuse", price: 3.8, category: "cafes", image: hero, available: true },
  { id: "p4", name: "Latte caramel glacé", description: "Espresso, lait froid, caramel maison", price: 5.2, category: "boissons", image: boisson, bestseller: true, available: true },
  { id: "p5", name: "Chocolat chaud", description: "Cacao 70 %, crème légère", price: 4.5, category: "boissons", image: boisson, available: true },
  { id: "p6", name: "Croissant pur beurre", description: "Feuilletage du matin", price: 1.9, category: "patisseries", image: patisserie, bestseller: true, available: true },
  { id: "p7", name: "Pain au chocolat", description: "Deux barres de chocolat noir", price: 2.1, category: "patisseries", image: patisserie, available: true },
];

export const tables: CafeTable[] = Array.from({ length: 10 }, (_, i) => ({
  id: `t${i + 1}`, number: i + 1, seats: [2, 2, 4, 4, 2, 6, 4, 2, 4, 8][i],
  status: (["libre", "occupee", "libre", "reservee", "libre", "occupee", "libre", "reservee", "libre", "libre"] as TableStatus[])[i],
  zone: i < 4 ? "Terrasse" : i < 8 ? "Salle" : "Salon", serverId: i % 2 ? "s1" : "s2",
}));

export const reservations: Reservation[] = [
  { id: "r1", clientName: "Amira B.", date: "2026-10-29", time: "09:30", people: 4, tableId: "t4", status: "confirmee" },
  { id: "r2", clientName: "Youssef K.", date: "2026-10-29", time: "15:00", people: 2, tableId: "t8", status: "en_attente" },
  { id: "r3", clientName: "Client", date: "2026-11-02", time: "10:00", people: 2, tableId: "t1", status: "confirmee" },
];

export const orders: Order[] = [
  { id: "c101", tableId: "t2", clientName: "Table 2", items: [{ productId: "p1", qty: 2 }, { productId: "p6", qty: 2 }], status: "en_preparation", createdAt: "09:12" },
  { id: "c102", tableId: "t6", clientName: "Table 6", items: [{ productId: "p4", qty: 3 }], status: "en_attente", createdAt: "09:20" },
  { id: "c103", clientName: "Client", items: [{ productId: "p2", qty: 1 }, { productId: "p7", qty: 1 }], status: "payee", createdAt: "Hier" },
];

export const servers: Server[] = [
  { id: "s1", name: "Sami", active: true },
  { id: "s2", name: "Lina", active: true },
  { id: "s3", name: "Karim", active: false },
];

export const loyaltyRules: LoyaltyRule[] = [
  { id: "l1", label: "Points par dinar dépensé", points: 10 },
  { id: "l2", label: "Bonus réservation honorée", points: 50 },
];

export const rewards: Reward[] = [
  { id: "w1", name: "Espresso offert", cost: 200 },
  { id: "w2", name: "Pâtisserie offerte", cost: 300 },
  { id: "w3", name: "Boisson signature offerte", cost: 500 },
];

export const timeSlots = ["08:00", "09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

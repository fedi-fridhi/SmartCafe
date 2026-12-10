import { createContext, useContext } from "react";
import type * as mock from "@/data/mock";
import type { CoffeeFlavor, DrinkOption, AuthUser, RegistrationResult } from "@/services/api";
export type CartLine = { productId: string; qty: number; option?: DrinkOption };

interface Store {
  role: mock.Role | null;
  user: AuthUser | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerClient: (account: {
    name: string;
    email: string;
    password: string;
  }) => Promise<RegistrationResult>;
  logout: () => Promise<void>;
  products: mock.Product[];
  setProducts: React.Dispatch<React.SetStateAction<mock.Product[]>>;
  coffeeFlavors: CoffeeFlavor[];
  coffeeFlavorsError: string | null;
  productsLoading: boolean;
  productsError: string | null;
  reloadProducts: () => void;
  tables: mock.CafeTable[];
  tablesLoaded: boolean;
  setTables: React.Dispatch<React.SetStateAction<mock.CafeTable[]>>;
  reservations: mock.Reservation[];
  setReservations: React.Dispatch<React.SetStateAction<mock.Reservation[]>>;
  reloadReservations: () => Promise<void>;
  reservationsError: string | null;
  orders: mock.Order[];
  setOrders: React.Dispatch<React.SetStateAction<mock.Order[]>>;
  cart: CartLine[];
  addToCart: (id: string, option?: DrinkOption) => void;
  removeFromCart: (id: string, option?: DrinkOption) => void;
  changeCartOption: (id: string, oldOption: DrinkOption, newOption: DrinkOption) => void;
  clearCart: () => void;
}

export const Ctx = createContext<Store | null>(null);
export function clearLegacyGuestStorage() {
  try {
    for (const key of ["smartcafe_guest_order", "smartcafe_guest_reservation"]) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    /* restricted storage */
  }
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore hors StoreProvider");
  return s;
}

export const formatPrice = (amount: number) =>
  `${amount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DT`;
export const orderTotal = (items: { productId: string; qty: number }[], products: mock.Product[]) =>
  items.reduce((s, i) => s + (products.find((p) => p.id === i.productId)?.price ?? 0) * i.qty, 0);

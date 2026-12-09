import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { beginAccountChange, endAccountChange } from "./guest-session-queue";
import * as mock from "@/data/mock";
import { api, type AuthUser, type RegistrationResult, type ReservationRecord, type TableRecord } from "@/services/api";

type CartLine = { productId: string; qty: number };

interface Store {
  role: mock.Role | null;
  user: AuthUser | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerClient: (account: { name: string; email: string; password: string }) => Promise<RegistrationResult>;
  logout: () => Promise<void>;
  products: mock.Product[];
  setProducts: React.Dispatch<React.SetStateAction<mock.Product[]>>;
  productsLoading: boolean;
  productsError: string | null;
  reloadProducts: () => void;
  tables: mock.CafeTable[];
  setTables: React.Dispatch<React.SetStateAction<mock.CafeTable[]>>;
  reservations: mock.Reservation[];
  setReservations: React.Dispatch<React.SetStateAction<mock.Reservation[]>>;
  reloadReservations: () => Promise<void>;
  reservationsError: string | null;
  orders: mock.Order[];
  setOrders: React.Dispatch<React.SetStateAction<mock.Order[]>>;
  cart: CartLine[];
  addToCart: (id: string) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
}

const Ctx = createContext<Store | null>(null);
export function clearLegacyGuestStorage(){try{for(const key of ['smartcafe_guest_order','smartcafe_guest_reservation']){sessionStorage.removeItem(key);localStorage.removeItem(key);}}catch{/* restricted storage */}}


export function StoreProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<mock.Role | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [products, setProducts] = useState<mock.Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [tables, setTables] = useState<mock.CafeTable[]>([]);
  const [reservations, setReservations] = useState<mock.Reservation[]>([]);
  const [reservationsError, setReservationsError] = useState<string | null>(null);
  const reservationRequest = useRef(0);
  const orderRequest = useRef(0);
  const [orders, setOrders] = useState<mock.Order[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);

  const mapTable = (table: TableRecord): mock.CafeTable => ({
    id: String(table.id),
    number: table.tableNumber,
    seats: table.capacity,
    status: table.status,
    cleanliness: table.cleanliness,
    zone: table.zone,
    layoutX: table.layoutX, layoutY: table.layoutY, tableShape: table.tableShape,
  });
  const mapReservation = (reservation: ReservationRecord): mock.Reservation => {
    const startsAt = new Date(reservation.startsAt);
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Tunis', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(startsAt).map(p => [p.type,p.value]));
    return {
      id: String(reservation.id),
      reference: reservation.reference,
      clientName: reservation.visitorName,
      email: reservation.email,
      date: `${parts['year']}-${parts['month']}-${parts['day']}`,
      time: `${parts['hour']}:${parts['minute']}`,
      people: reservation.partySize,
      tableId: String(reservation.tableId),
      status: reservation.status,
    };
  };

  const reloadProducts = useCallback(() => {
    setProductsLoading(true);
    setProductsError(null);
    api
      .getProducts()
      .then((list) => {
        setProducts(list);
        setProductsError(null);
      })
      .catch((err: unknown) => {
        setProducts([]);
        setProductsError(err instanceof Error ? err.message : "Impossible de charger les produits");
      })
      .finally(() => setProductsLoading(false));
  }, []);

  const reloadTables = useCallback(() => {
    api.getTables().then((items) => setTables(items.map(mapTable))).catch(() => setTables([]));
  }, []);

  const reloadReservations = useCallback(async () => {
    const request = ++reservationRequest.current;
    try {
      const items = await api.getReservations();
      if (request !== reservationRequest.current) return;
      setReservations(items.map(mapReservation));
      setReservationsError(null);
    } catch (reason) {
      if (request === reservationRequest.current) setReservationsError(reason instanceof Error ? reason.message : "Impossible de charger les réservations.");
    }
  }, []);

  const reloadOrders = useCallback(() => {
    const request=++orderRequest.current;
    api.getOrders().then((items) => {if(request!==orderRequest.current)return;setOrders(items.map((order) => ({
      id: String(order.id),
      tableId: String(order.tableId),
      clientName: `Table ${order.tableId}`,
      items: order.items.map((item) => ({ productId: item.productId, qty: item.quantity })),
      status: order.status,
      paymentStatus: order.paymentStatus,
      createdAt: new Date(order.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    })));}).catch(() => {if(request===orderRequest.current)setOrders([]);});
  }, []);

  useEffect(() => {
    clearLegacyGuestStorage();
    api.getCurrentUser()
      .then((currentUser) => {
        try {
          sessionStorage.removeItem('smartcafe_guest_order');
          sessionStorage.removeItem('smartcafe_guest_reservation');
          localStorage.removeItem('smartcafe_guest_order');
          localStorage.removeItem('smartcafe_guest_reservation');
        } catch { /* No browser storage available. */ }
        setUser(currentUser);
        setRole(currentUser.role);
      })
      .catch(() => {
        setUser(null);
        setRole(null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    if(authLoading)return;
    if(role==='barista' || role==='serveur' || role==='admin'){setProducts([]);setProductsLoading(false);setProductsError(null);return;}
    reloadProducts();
  }, [reloadProducts, authLoading, role]);

  useEffect(() => {
    if(authLoading)return;
    if(role==='barista' || role==='admin'){setTables([]);return;}
    reloadTables();
  }, [reloadTables, authLoading, role]);

  useEffect(() => {
    if (user && (user.role === "serveur" || user.role === "gerant")) {
      reloadReservations();
      reloadOrders();
    }
  }, [user, reloadReservations, reloadOrders]);

  const clearPrivateBrowserSession = () => {
    try {
      sessionStorage.removeItem('smartcafe_guest_order');
      sessionStorage.removeItem('smartcafe_guest_reservation');
      // V22 stored guest codes in localStorage: erase old copies as well.
      localStorage.removeItem('smartcafe_guest_order');
      localStorage.removeItem('smartcafe_guest_reservation');
      sessionStorage.removeItem('smartcafe.client.tab');
      sessionStorage.removeItem('smartcafe.gerant.tab');
    } catch { /* Private mode may restrict storage. */ }
  };

  const resetAccountData = () => {
    reservationRequest.current += 1;
    orderRequest.current += 1;
    setReservationsError(null);
    setReservations([]);
    setOrders([]);
    setCart([]);
  };

  const login = async (email: string, password: string) => {
    await beginAccountChange();
    try {
    const currentUser = await api.login(email, password);
    clearPrivateBrowserSession();
    resetAccountData();
    setUser(currentUser);
    setRole(currentUser.role);
    return currentUser;
    }finally{endAccountChange();}
  };

  const registerClient = async (account: { name: string; email: string; password: string }) => {
    await beginAccountChange();
    try {
    const currentUser = await api.registerClient(account);
    if ("verificationRequired" in currentUser) return currentUser;
    clearPrivateBrowserSession();
    resetAccountData();
    setUser(currentUser);
    setRole(currentUser.role);
    return currentUser;
    }finally{endAccountChange();}
  };

  const logout = async () => {
    await beginAccountChange();
    try {
    await api.logout();
    clearPrivateBrowserSession();
    resetAccountData();
    setUser(null);
    setRole(null);
    }finally{endAccountChange();}
  };

  const addToCart = (id: string) =>
    setCart((c) => (c.some((l) => l.productId === id) ? c.map((l) => (l.productId === id ? { ...l, qty: l.qty + 1 } : l)) : [...c, { productId: id, qty: 1 }]));
  const removeFromCart = (id: string) =>
    setCart((c) => c.flatMap((l) => (l.productId !== id ? [l] : l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : [])));

  return (
    <Ctx.Provider value={{ role, user, authLoading, login, registerClient, logout, products, setProducts, productsLoading, productsError, reloadProducts, tables, setTables, reservations, setReservations, reloadReservations, reservationsError, orders, setOrders, cart, addToCart, removeFromCart, clearCart: () => setCart([]) }}>
      {children}
    </Ctx.Provider>
  );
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

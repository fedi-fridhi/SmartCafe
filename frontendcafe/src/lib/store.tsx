import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLiveConnection } from '@/hooks/use-live-connection';
import type { CoffeeFlavor, DrinkOption } from '@/services/api';
import { beginAccountChange, endAccountChange } from "./guest-session-queue";
import * as mock from "@/data/mock";
import { api, type AuthUser, type RegistrationResult, type ReservationRecord, type TableRecord } from "@/services/api";

type CartLine = { productId: string; qty: number; option?: DrinkOption };

interface Store {
  role: mock.Role | null;
  user: AuthUser | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerClient: (account: { name: string; email: string; password: string }) => Promise<RegistrationResult>;
  logout: () => Promise<void>;
  products: mock.Product[];
  setProducts: React.Dispatch<React.SetStateAction<mock.Product[]>>;
  coffeeFlavors: CoffeeFlavor[];
  coffeeFlavorsError:string|null;
  productsLoading: boolean;
  productsError: string | null;
  reloadProducts: () => void;
  tables: mock.CafeTable[];
  tablesLoaded:boolean;
  setTables: React.Dispatch<React.SetStateAction<mock.CafeTable[]>>;
  reservations: mock.Reservation[];
  setReservations: React.Dispatch<React.SetStateAction<mock.Reservation[]>>;
  reloadReservations: () => Promise<void>;
  reservationsError: string | null;
  orders: mock.Order[];
  setOrders: React.Dispatch<React.SetStateAction<mock.Order[]>>;
  cart: CartLine[];
  addToCart: (id: string, option?:DrinkOption) => void;
  removeFromCart: (id: string, option?:DrinkOption) => void;
  changeCartOption: (id:string, oldOption:DrinkOption, newOption:DrinkOption) => void;
  clearCart: () => void;
}

const Ctx = createContext<Store | null>(null);
export function clearLegacyGuestStorage(){try{for(const key of ['smartcafe_guest_order','smartcafe_guest_reservation']){sessionStorage.removeItem(key);localStorage.removeItem(key);}}catch{/* restricted storage */}}


export function StoreProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<mock.Role | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [products, setProducts] = useState<mock.Product[]>([]);
  const [coffeeFlavors,setCoffeeFlavors]=useState<CoffeeFlavor[]>([]);
  const [coffeeFlavorsError,setCoffeeFlavorsError]=useState<string|null>(null);
  const flavorRequest=useRef(0);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [tablesLoaded,setTablesLoaded]=useState(false);
  const [tables, setTables] = useState<mock.CafeTable[]>([]);
  const [reservations, setReservations] = useState<mock.Reservation[]>([]);
  const [reservationsError, setReservationsError] = useState<string | null>(null);
  const reservationRequest = useRef(0);
  const orderRequest = useRef(0);
  const tableRequest = useRef(0);
  const [orders, setOrders] = useState<mock.Order[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);

  const mapTable = (table: TableRecord): mock.CafeTable => ({
    id: String(table.id),
    number: table.tableNumber,
    seats: table.capacity,
    status: table.status,
    cleanliness: table.cleanliness,
    zone: table.zone, occupiedSince:table.occupiedSince??null,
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

  const reloadTables = useCallback(async () => {
    const request=++tableRequest.current;
    try {const items=await api.getTables();if(request===tableRequest.current){setTables(items.map(mapTable));setTablesLoaded(true);}}
    catch { /* transient error: preserve previous snapshot; server still validates availability */ }
  }, []);
  useLiveConnection(reloadTables,!authLoading&&role!=='barista'&&role!=='admin',user,undefined,'availability');
  const reloadFlavors=useCallback(async()=>{const request=++flavorRequest.current;try{const rows=await api.getCoffeeFlavors();if(request===flavorRequest.current){setCoffeeFlavors(rows);setCoffeeFlavorsError(null);}}catch{if(request===flavorRequest.current){setCoffeeFlavors([]);setCoffeeFlavorsError('Les arômes sont momentanément indisponibles.');}}},[]);
  useLiveConnection(reloadFlavors,!authLoading&&(!role||role==='client'||role==='gerant'),user,undefined,'catalog');
  useEffect(()=>{if(!authLoading&&(!role||role==='client'||role==='gerant'))void reloadFlavors();else{flavorRequest.current++;setCoffeeFlavors([]);}},[authLoading,role,reloadFlavors]);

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
    if(role==='barista' || role==='admin'){tableRequest.current++;setTables([]);setTablesLoaded(false);return;}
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

  const sameLine=(l:CartLine,id:string,option:DrinkOption)=>l.productId===id&&(l.option??'standard')===option;
  const addToCart=(id:string,option:DrinkOption='standard')=>setCart(c=>c.some(l=>sameLine(l,id,option))?c.map(l=>sameLine(l,id,option)?{...l,qty:l.qty+1}:l):[...c,{productId:id,qty:1,option}]);
  const removeFromCart=(id:string,option:DrinkOption='standard')=>setCart(c=>c.flatMap(l=>!sameLine(l,id,option)?[l]:l.qty>1?[{...l,qty:l.qty-1}]:[]));
  const changeCartOption=(id:string,oldOption:DrinkOption,newOption:DrinkOption)=>setCart(c=>{if(oldOption===newOption)return c;const old=c.find(l=>sameLine(l,id,oldOption));if(!old)return c;const rest=c.filter(l=>!sameLine(l,id,oldOption));return rest.some(l=>sameLine(l,id,newOption))?rest.map(l=>sameLine(l,id,newOption)?{...l,qty:l.qty+old.qty}:l):[...rest,{...old,option:newOption}];});

  return (
    <Ctx.Provider value={{ role, user, authLoading, login, registerClient, logout, products, setProducts, coffeeFlavors,coffeeFlavorsError,productsLoading, productsError, reloadProducts, tables,tablesLoaded, setTables, reservations, setReservations, reloadReservations, reservationsError, orders, setOrders, cart, addToCart, removeFromCart, changeCartOption, clearCart: () => setCart([]) }}>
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

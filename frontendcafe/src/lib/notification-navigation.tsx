import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { NotificationRecord } from "@/services/api";
export type NotificationRole = "gerant" | "serveur" | "barista" | "client" | "guest";
export type Destination = {
  path: "/gerant" | "/serveur" | "/barista" | "/client" | "/reservation" | "/suivi" | "/menu" | "/reclamations";
  tab: string;
  resource?: string | undefined;
  id?: string | undefined;
  receiptId?: number | undefined;
};
export function notificationDestination(
  role: NotificationRole,
  n: Pick<NotificationRecord, "kind" | "resourceId" | "eventKey">,
): Destination | null {
  const id = n.resourceId == null ? undefined : String(n.resourceId);
  const target = (
    path: Destination["path"],
    tab: string,
    resource?: string,
    resourceId = id,
  ): Destination => ({ path, tab, resource, id: resourceId });
  const k = n.kind;
  if (role === "guest") return null; // guest destinations are built only from verified scopes
  if(k==="table_access_requested"&&(role==="serveur"||role==="gerant"))return target(role==="serveur"?"/serveur":"/gerant","tables","table-access");
  if(k.startsWith("approval_")) {
    if(role==="gerant")return target("/gerant","commandes","approval");
    if(role==="client")return target("/client","commandes","approval");
    if(role==="serveur")return target("/serveur","commandes","approval");
    return null;
  }
  if(k==="security_order_rate"&&role==="gerant")return target("/gerant","commandes");
  if (k.startsWith("reservation_")) {
    if (role === "gerant" || role === "client")
      return target(role === "gerant" ? "/gerant" : "/client", "reservations", "reservation");
    if (role === "serveur") return target("/serveur", "reservations", "reservation");
  }
  if (k.startsWith("complaint_") && (role === "gerant" || role === "client"))
    return target(role === "gerant" ? "/gerant" : "/client", "reclamations", "complaint");
  if (k === "stock_low" && role === "gerant")
    return target("/gerant", "produits", "product", /^stock\.\d+\.([\w-]+)$/.exec(n.eventKey)?.[1]);
  if (k.startsWith("consumption_") || k.startsWith("table_")) {
    if (role === "gerant" || role === "serveur")
      return target(role === "gerant" ? "/gerant" : "/serveur", "tables", "table");
    if (role === "client" && k.startsWith("consumption_"))
      return target("/client", "commandes", "consumption");
  }
  if (k.startsWith("order_") || k.startsWith("payment_") || k === "receipt_created") {
    if (
      role === "barista" &&
      k.startsWith("order_") &&
      !["order_payment", "order_refund"].includes(k)
    )
      return target("/barista", "commandes", "order");
    if (role === "serveur")
      return target("/serveur", "commandes", k === "payment_requested" ? "payment" : "order");
    if (role === "gerant") return target("/gerant", "commandes", "order");
    if (role === "client" && k === "receipt_created") {
      const receiptId = Number(/^receipt\.created\.(\d+)$/.exec(n.eventKey)?.[1]);
      return {
        ...target("/client", "paiements", "order"),
        ...(Number.isSafeInteger(receiptId) && receiptId > 0 ? { receiptId } : {}),
      };
    }
    if (role === "client")
      return target(
        "/client",
        k === "receipt_created" ||
          k === "order_payment" ||
          k === "order_refund" ||
          k.startsWith("payment_")
          ? "paiements"
          : "commandes",
        "order",
      );
  }
  return null;
}
type Selection = Destination & { sequence: number };
const NavContext = createContext<{
  selection: Selection | null;
  select: (d: Destination) => void;
  clear: () => void;
}>({ selection: null, select: () => {}, clear: () => {} });
export function NotificationNavigationProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  return (
    <NavContext.Provider
      value={{
        selection,
        select: (d) => setSelection((old) => ({ ...d, sequence: (old?.sequence ?? 0) + 1 })),
        clear: () => setSelection(null),
      }}
    >
      {children}
    </NavContext.Provider>
  );
}
export const useNotificationNavigation = () => useContext(NavContext);
export function useNotificationFocus(path: Destination["path"], onTab?: (tab: string) => void) {
  const { selection } = useNotificationNavigation();
  const target = selection?.path === path ? selection : null;
  useEffect(() => {
    if (target) onTab?.(target.tab);
  }, [target]);
  useEffect(() => {
    if (!target?.resource || !target.id) return;
    let element: HTMLElement | undefined;
    let timer: number | undefined;
    const find = () => {
      const found = Array.from(
        document.querySelectorAll<HTMLElement>("[data-notification-resource]"),
      ).find(
        (el) =>
          el.dataset["notificationResource"] === `${target.resource}:${target.id}` &&
          !el.closest("[hidden]") &&
          !el.closest("details:not([open])"),
      );
      if (!found) return;
      element = found;
      observer.disconnect();
      window.clearTimeout(timeout);
      found.classList.add("notification-focus");
      found.scrollIntoView?.({ block: "center", behavior: "auto" });
      found.focus({ preventScroll: true });
      timer = window.setTimeout(() => found.classList.remove("notification-focus"), 3500);
    };
    const observer = new MutationObserver(find);
    const timeout = window.setTimeout(() => {
      observer.disconnect();
      toast.info("L’élément concerné n’est plus disponible dans cette vue.");
    }, 5000);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "data-state", "open"],
    });
    find();
    return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
      window.clearTimeout(timer);
      element?.classList.remove("notification-focus");
    };
  }, [target]);
  return target;
}
export function resourceAttributes(resource: string, id: string | number) {
  return { "data-notification-resource": `${resource}:${id}`, tabIndex: -1 };
}
export function formatDateTime(value: string | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date indisponible";
  const options = { timeZone: "Africa/Tunis" };
  return `${date.toLocaleDateString("fr-FR", options)} à ${date.toLocaleTimeString("fr-FR", { ...options, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
}

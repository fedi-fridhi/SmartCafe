import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  api,
  type GuestOrderStatus,
  type OrderApproval,
  type GuestOrderTracking,
  type ComplaintRecord,
} from "@/services/api";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { queueGuestWrite } from "./guest-session-queue";
import { useStore } from "@/lib/store";
import { toast } from "sonner";
import { orderStatusLabels, reservationStatusLabels } from "@/data/mock";
import {
  Context,
  empty,
  type GuestBooking,
  type GuestNote,
  type BookingStatus,
} from "./guest-notifications";
/** Only verified scopes enter this provider. Secrets are kept in memory; no URL or localStorage. */
export function GuestNotificationsProvider({
  children,
  pathname,
}: {
  children: ReactNode;
  pathname?: string;
}) {
  const { role, authLoading, clearCart, setOrders } = useStore();
  const [epoch, setEpoch] = useState(0);
  const restored = useRef(false);
  const queue = queueGuestWrite;
  const persistedBooking = useRef<string | null>(null),
    persistedOrder = useRef<string | null>(null);
  const [approval, setApproval] = useState<OrderApproval | null>(null);
  const approvalRef = useRef<OrderApproval | null>(null),
    approvalEpoch = useRef(0);
  const [booking, setBooking] = useState<GuestBooking | null>(null);
  const [order, setOrder] = useState<GuestOrderTracking | null>(null);
  const [bookingStatus, setBookingStatus] = useState<BookingStatus | null>(null);
  const [orderStatus, setOrderStatus] = useState<GuestOrderStatus | null>(null);
  const [notes, setNotes] = useState<GuestNote[]>([]);
  const [noteStates, setNoteStates] = useState<
    Record<string, { readAt: string | null; deletedAt: string | null }>
  >({});
  const visibleNotes = notes
    .filter(
      (n) =>
        (typeof api.guestNoteState !== "function" || noteStates[n.id] !== undefined) &&
        !noteStates[n.id]?.deletedAt,
    )
    .map((n) => ({ ...n, readAt: noteStates[n.id]?.readAt ?? n.readAt }));
  const [bookingComplaints, setBookingComplaints] = useState<ComplaintRecord[]>([]);
  const [orderComplaints, setOrderComplaints] = useState<ComplaintRecord[]>([]);
  const [orderReceipts, setOrderReceipts] = useState<Awaited<ReturnType<typeof api.guestReceipts>>>(
    [],
  );
  const hydrated = useRef(new Set<string>());
  const bRef = useRef(booking),
    oRef = useRef(order);
  const noteIds = useRef(new Set<string>());
  const pendingBooking = useRef<{ scope: GuestBooking; task: Promise<void> } | null>(null);
  const pendingOrder = useRef<{ scope: GuestOrderTracking; task: Promise<void> } | null>(null);
  useEffect(() => {
    if (role) {
      approvalEpoch.current++;
      approvalRef.current = null;
      setApproval(null);
      bRef.current = null;
      oRef.current = null;
      setBooking(null);
      setOrder(null);
      setBookingStatus(null);
      setOrderStatus(null);
      setNotes([]);
      setNoteStates({});
      setBookingComplaints([]);
      setOrderComplaints([]);
      setOrderReceipts([]);
      noteIds.current.clear();
      hydrated.current.clear();
    }
  }, [role]);
  useEffect(
    () => () => {
      bRef.current = null;
      oRef.current = null;
    },
    [],
  );
  async function quit() {
    const oldBooking = bRef.current,
      oldOrder = oRef.current;
    approvalEpoch.current++;
    bRef.current = null;
    oRef.current = null;
    try {
      await queue(() => api.clearGuestSession());
    } catch {
      bRef.current = oldBooking;
      oRef.current = oldOrder;
      toast.error("Impossible de fermer le suivi. Réessayez.");
      throw new Error("Suivi non fermé");
    }
    bRef.current = oldBooking;
    oRef.current = oldOrder;
    persistedBooking.current = null;
    persistedOrder.current = null;
    approvalRef.current = null;
    setApproval(null);
    remove("approval:");
    trackBooking(null);
    trackOrder(null);
    clearCart?.();
    setOrders?.([]);
    setEpoch((e) => e + 1);
  }
  const remove = useCallback((prefix: string) => {
    hydrated.current.delete(prefix.split(":")[0]!);
    for (const id of noteIds.current) if (id.startsWith(prefix)) noteIds.current.delete(id);
    setNotes((old) => old.filter((n) => !n.id.startsWith(prefix)));
  }, []);
  const trackBooking = useCallback(
    (value: GuestBooking | null) => {
      if (bRef.current?.reference === value?.reference && bRef.current?.code === value?.code)
        return;
      bRef.current = value;
      setBooking(value);
      setBookingStatus(null);
      setBookingComplaints([]);
      remove("booking:");
    },
    [remove],
  );
  const trackOrder = useCallback(
    (value: GuestOrderTracking | null) => {
      if (
        oRef.current?.trackingToken === value?.trackingToken &&
        oRef.current?.guestName === value?.guestName
      )
        return;
      oRef.current = value;
      setOrder(value);
      setOrderStatus(null);
      setOrderComplaints([]);
      setOrderReceipts([]);
      remove("order:");
    },
    [remove],
  );
  useEffect(() => {
    if (authLoading || role || restored.current) return;
    restored.current = true;
    let active = true;
    if (typeof api.restoreGuestSession === "function")
      void api
        .restoreGuestSession()
        .then((value) => {
          if (!active) return;
          if (value.booking && !bRef.current) {
            persistedBooking.current = value.booking.reference;
            trackBooking(value.booking);
          }
          if (value.order && !oRef.current) {
            persistedOrder.current = value.order.trackingToken;
            trackOrder(value.order);
          }
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [authLoading, role, trackBooking, trackOrder]);
  const navigationState = useRef({
    bookingStatus,
    orderStatus,
    trackBooking,
    trackOrder,
    clearCart,
    setOrders,
  });
  navigationState.current = {
    bookingStatus,
    orderStatus,
    trackBooking,
    trackOrder,
    clearCart,
    setOrders,
  };
  // Clear completed tracking on navigation, not on status polling.
  useEffect(() => {
    if (!pathname) return;
    const { bookingStatus, orderStatus, trackBooking, trackOrder, clearCart, setOrders } =
      navigationState.current;
    if (
      pathname !== "/reservation" &&
      pathname !== "/reclamations" &&
      bookingStatus &&
      !["en_attente", "confirmee"].includes(bookingStatus.status)
    )
      trackBooking(null);
    if (
      pathname !== "/suivi" &&
      pathname !== "/reclamations" &&
      orderStatus &&
      (orderStatus.status === "annulee" ||
        (["paye", "rembourse"].includes(orderStatus.paymentStatus) &&
          !orderStatus.activeOccupation))
    ) {
      trackOrder(null);
      clearCart?.();
      setOrders?.([]);
    }
  }, [pathname]);
  const add = useCallback((note: Omit<GuestNote, "readAt" | "createdAt">, createdAt?: string) => {
    if (noteIds.current.has(note.id)) return;
    const existing = hydrated.current.has(note.id.split(":")[0]!);
    noteIds.current.add(note.id);
    setNotes((old) =>
      [{ ...note, readAt: null, createdAt: createdAt ?? new Date().toISOString() }, ...old].slice(
        0,
        100,
      ),
    );
    if (existing) toast.info(note.title);
  }, []);
  const addComplaints = useCallback(
    (rows: ComplaintRecord[], kind: "booking" | "order", reference: string) => {
      for (const c of rows) {
        const replies = c.replies?.length
          ? c.replies
          : c.respondedAt
            ? [{ id: c.id, createdAt: c.respondedAt, response: c.response ?? "" }]
            : [];
        for (const reply of replies)
          if (!("authorKind" in reply) || reply.authorKind !== "customer")
            add(
              {
                id: `${kind}:${reference}:complaint:${c.id}:${reply.id}:${reply.createdAt}`,
                title: "Réponse du gérant",
                message: `Réclamation n°${c.id}`,
                destination: {
                  path: "/reclamations",
                  tab: kind,
                  resource: "complaint",
                  id: String(c.id),
                },
              },
              reply.createdAt,
            );
      }
    },
    [add],
  );
  const trackApproval = useCallback(
    (value: OrderApproval | null) => {
      if (role) return;
      if (!value) {
        approvalEpoch.current++;
        approvalRef.current = null;
        setApproval(null);
        remove("approval:");
        return;
      }
      const old = approvalRef.current;
      if (old?.id === value.id && old.status !== "pending" && value.status === "pending") return;
      if (old?.id !== value.id) {
        remove("approval:");
        approvalEpoch.current++;
      }
      approvalRef.current = value;
      setApproval(value);
      const label =
        value.status === "pending"
          ? "En attente de validation"
          : value.status === "authorized"
            ? "Autorisation accordée : code requis"
            : value.status === "approved"
              ? "Commande autorisée"
              : value.status === "refused"
                ? "Commande refusée"
                : "Demande expirée";
      add(
        {
          id: `approval:${value.id}:${value.status}`,
          title: label,
          message: `Table ${value.tableNumber} · ${value.amount.toFixed(2)} DT`,
          destination: {
            path: "/menu",
            tab: "commandes",
            resource: "approval",
            id: String(value.id),
          },
        },
        value.decidedAt ?? value.createdAt,
      );
      hydrated.current.add("approval");
      if (
        value.status === "approved" &&
        value.trackingToken &&
        value.guestName &&
        (old?.id !== value.id || old?.status !== "approved")
      ) {
        trackOrder({
          ...(value.reference ? { reference: value.reference } : {}),
          guestName: value.guestName,
          trackingToken: value.trackingToken,
        });
        if (old?.status === "pending" || old?.status === "authorized") clearCart?.();
      }
    },
    [role, remove, add, trackOrder, clearCart],
  );
  const refreshApproval = useCallback(async () => {
    if (role || authLoading || typeof api.guestApproval !== "function") return;
    const generation = approvalEpoch.current;
    const result = await api.guestApproval();
    if (generation !== approvalEpoch.current) return;
    if (result.approval) trackApproval(result.approval);
    else if (approvalRef.current) {
      approvalRef.current = null;
      setApproval(null);
      remove("approval:");
    }
  }, [role, authLoading, trackApproval, remove]);
  useEffect(() => {
    if (!role && !authLoading) void refreshApproval().catch(() => {});
  }, [role, authLoading, epoch, refreshApproval]);
  useLiveUpdates(
    refreshApproval,
    !!approval && !role && !authLoading,
    approval ? { kind: "approval", id: approval.id } : undefined,
  );
  const refreshBooking = useCallback(async () => {
    const scope = bRef.current;
    if (!scope || role) return;
    if (pendingBooking.current?.scope === scope) return pendingBooking.current.task;
    const task = (async () => {
      const result = await api.findGuestReference(scope.reference, scope.code);
      if (bRef.current !== scope) return;
      setBookingStatus(result);
      if (["en_attente", "confirmee"].includes(result.status)) {
        if (
          persistedBooking.current !== scope.reference &&
          typeof api.saveGuestBooking === "function"
        ) {
          persistedBooking.current = scope.reference;
          void queue(() =>
            bRef.current === scope ? api.saveGuestBooking(scope) : Promise.resolve(),
          ).catch(() => {
            if (bRef.current === scope) persistedBooking.current = null;
          });
        }
      } else if (persistedBooking.current) {
        persistedBooking.current = null;
        if (typeof api.clearGuestSession === "function")
          void queue(() =>
            bRef.current === scope ? api.clearGuestSession("booking") : Promise.resolve(),
          ).catch(() => {});
      }
      add({
        id: `booking:${scope.reference}:${result.status}`,
        title: `Réservation : ${reservationStatusLabels[result.status as keyof typeof reservationStatusLabels] ?? result.status}`,
        message: result.reference,
        destination: {
          path: "/reservation",
          tab: "suivi",
          resource: "guest-booking",
          id: scope.reference,
        },
      });
      try {
        const rows = await api.guestComplaints(scope.reference, scope.code);
        if (bRef.current === scope) {
          setBookingComplaints(rows);
          addComplaints(rows, "booking", scope.reference);
        }
      } catch {
        /* independent */
      }
      if (bRef.current === scope) hydrated.current.add("booking");
    })();
    pendingBooking.current = { scope, task };
    try {
      await task;
    } finally {
      if (pendingBooking.current?.task === task) pendingBooking.current = null;
    }
  }, [role, queue, add, addComplaints]);
  const refreshOrder = useCallback(async () => {
    const scope = oRef.current;
    if (!scope || role) return;
    if (pendingOrder.current?.scope === scope) return pendingOrder.current.task;
    const task = (async () => {
      const result = await api.trackGuestOrder(scope);
      if (oRef.current !== scope) return;
      setOrderStatus(result);
      if (
        result.status !== "annulee" &&
        (!["paye", "rembourse"].includes(result.paymentStatus) || result.activeOccupation)
      ) {
        if (
          persistedOrder.current !== scope.trackingToken &&
          typeof api.saveGuestOrder === "function"
        ) {
          persistedOrder.current = scope.trackingToken;
          void queue(() =>
            oRef.current === scope ? api.saveGuestOrder(scope) : Promise.resolve(),
          ).catch(() => {
            if (oRef.current === scope) persistedOrder.current = null;
          });
        }
      } else if (persistedOrder.current) {
        persistedOrder.current = null;
        if (typeof api.clearGuestSession === "function")
          void queue(() =>
            oRef.current === scope ? api.clearGuestSession("order") : Promise.resolve(),
          ).catch(() => {});
      }
      add({
        id: `order:${result.reference}:${result.status}:${result.paymentStatus}`,
        title: `Commande : ${orderStatusLabels[result.status] ?? result.status}`,
        message: `${result.reference} · Paiement : ${result.paymentStatus.replaceAll("_", " ")}`,
        destination: {
          path: "/suivi",
          tab: "commandes",
          resource: "guest-order",
          id: result.reference,
        },
      });
      if (result.consumption && result.consumption.state !== "ok")
        add({
          id: `order:${result.reference}:${result.consumption.state}:${result.consumption.dueAt}`,
          title:
            result.consumption.state === "expired"
              ? "Nouvelle consommation nécessaire"
              : "Rappel de consommation",
          message: `Table ${result.consumption.tableNumber}`,
          destination: {
            path: "/suivi",
            tab: "commandes",
            resource: "guest-order",
            id: result.reference,
          },
        });
      const [complaints, receipts] = await Promise.allSettled([
        api.guestOrderComplaints(scope),
        result.paymentStatus === "non_paye" ? Promise.resolve([]) : api.guestReceipts(scope),
      ]);
      if (oRef.current !== scope) return;
      if (complaints.status === "fulfilled") {
        setOrderComplaints(complaints.value);
        addComplaints(complaints.value, "order", result.reference);
      }
      if (receipts.status === "fulfilled") {
        setOrderReceipts(receipts.value);
        for (const r of receipts.value)
          add(
            {
              id: `order:${result.reference}:receipt:${r.id}`,
              title: "Reçu disponible",
              message: result.reference,
              destination: {
                path: "/suivi",
                tab: "commandes",
                resource: "guest-order",
                id: result.reference,
                receiptId: r.id,
              },
            },
            r.createdAt,
          );
      }
      hydrated.current.add("order");
    })();
    pendingOrder.current = { scope, task };
    try {
      await task;
    } finally {
      if (pendingOrder.current?.task === task) pendingOrder.current = null;
    }
  }, [role, queue, add, addComplaints]);
  useEffect(() => {
    if (booking && !role) void refreshBooking().catch(() => {});
  }, [booking, role, refreshBooking]);
  useEffect(() => {
    if (order && !role) void refreshOrder().catch(() => {});
  }, [order, role, refreshOrder]);
  useLiveUpdates(
    refreshBooking,
    !!booking && !role && !authLoading,
    booking ? { kind: "reservation", ...booking } : undefined,
  );
  useLiveUpdates(
    refreshOrder,
    !!order && !role && !authLoading,
    order ? { kind: "order", name: order.guestName, code: order.trackingToken } : undefined,
  );
  function mergeNoteStates(rows: Awaited<ReturnType<typeof api.guestNoteState>>) {
    setNoteStates((old) => {
      const next = { ...old };
      for (const r of rows)
        next[r.id] = {
          readAt: old[r.id]?.readAt ?? r.readAt,
          deletedAt: old[r.id]?.deletedAt ?? r.deletedAt,
        };
      return next;
    });
  }
  const noteKey = notes.map((n) => n.id).join("|");
  useEffect(() => {
    if (role || !noteKey || typeof api.guestNoteState !== "function") return;
    let active = true;
    const refresh = () => {
      void api
        .guestNoteState("list", noteKey.split("|"), booking ?? undefined, order ?? undefined)
        .then((rows) => {
          if (active) mergeNoteStates(rows);
        })
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [noteKey, booking, order, role]);
  async function changeNotes(action: "read" | "delete", target?: string) {
    const ids = visibleNotes
      .filter(
        (n) =>
          target === undefined ||
          target === "all" ||
          (target === "read" && n.readAt) ||
          n.id === target,
      )
      .map((n) => n.id);
    if (!ids.length) return;
    if (typeof api.guestNoteState !== "function") {
      if (action === "read")
        setNotes((old) =>
          old.map((n) => (ids.includes(n.id) ? { ...n, readAt: new Date().toISOString() } : n)),
        );
      return;
    }
    const rows = await api.guestNoteState(action, ids, booking ?? undefined, order ?? undefined);
    mergeNoteStates(rows);
  }
  return (
    <Context.Provider
      value={
        role
          ? { ...empty, managed: true }
          : {
              managed: true,
              approval,
              trackApproval,
              refreshApproval,
              booking,
              order,
              bookingStatus,
              orderStatus,
              bookingComplaints,
              orderComplaints,
              orderReceipts,
              notes: visibleNotes,
              trackBooking,
              trackOrder,
              quit,
              refreshBooking,
              refreshOrder,
              read: (id) => changeNotes("read", id),
              removeNotes: (target) => changeNotes("delete", target),
            }
      }
    >
      <Fragment key={epoch}>{children}</Fragment>
    </Context.Provider>
  );
}

import { createContext, useContext } from "react";
import {
  api,
  type GuestOrderStatus,
  type OrderApproval,
  type GuestOrderTracking,
  type ComplaintRecord,
} from "@/services/api";
import type { Destination } from "./notification-navigation";
export type GuestBooking = { reference: string; code: string };
export type BookingStatus = Awaited<ReturnType<typeof api.findGuestReference>>;
export type GuestNote = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  destination: Destination;
};
type State = {
  managed: boolean;
  approval: OrderApproval | null;
  trackApproval: (value: OrderApproval | null) => void;
  refreshApproval: () => Promise<void>;
  booking: GuestBooking | null;
  order: GuestOrderTracking | null;
  bookingStatus: BookingStatus | null;
  orderStatus: GuestOrderStatus | null;
  bookingComplaints: ComplaintRecord[];
  orderComplaints: ComplaintRecord[];
  orderReceipts: Awaited<ReturnType<typeof api.guestReceipts>>;
  notes: GuestNote[];
  trackBooking: (value: GuestBooking | null) => void;
  trackOrder: (value: GuestOrderTracking | null) => void;
  refreshBooking: () => Promise<void>;
  refreshOrder: () => Promise<void>;
  read: (id?: string) => void | Promise<void>;
  removeNotes: (target: string) => Promise<void>;
  quit: () => Promise<void>;
};
export const empty: State = {
  managed: false,
  approval: null,
  trackApproval: () => {},
  refreshApproval: async () => {},
  booking: null,
  order: null,
  bookingStatus: null,
  orderStatus: null,
  bookingComplaints: [],
  orderComplaints: [],
  orderReceipts: [],
  notes: [],
  trackBooking: () => {},
  trackOrder: () => {},
  refreshBooking: async () => {},
  refreshOrder: async () => {},
  read: () => {},
  removeNotes: async () => {},
  quit: async () => {},
};
export const Context = createContext<State>(empty);
export const useGuestNotifications = () => useContext(Context);

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotificationNavigationProvider } from "@/lib/notification-navigation-provider";
import { CustomerMessages } from "@/components/shared/CustomerMessages";
import { NotificationBell } from "@/components/shared/NotificationBell";
import {
  useNotificationNavigation,
  notificationDestination,
  formatDateTime,
  resourceAttributes,
  useNotificationFocus,
} from "@/lib/notification-navigation";
const { api, navigate } = vi.hoisted(() => ({
  api: {
    listComplaints: vi.fn(),
    notificationsFor: vi.fn(),
    notificationsCountFor: vi.fn(),
    readFor: vi.fn(),
    deleteNotifications: vi.fn(),
    consumptionStatus: vi.fn(),
  },
  navigate: vi.fn(),
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/hooks/use-live-updates", () => ({ useLiveUpdates: () => {} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
const note = {
  id: 1,
  eventKey: "reservation.created.7",
  kind: "reservation_created",
  title: "Nouvelle réservation",
  message: "Réservation SC-TEST42",
  resourceId: 7,
  createdAt: "2026-12-08T20:03:00Z",
  readAt: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  api.notificationsFor.mockResolvedValue([note]);
  api.notificationsCountFor.mockResolvedValue({ count: 1 });
  api.consumptionStatus.mockResolvedValue([]);
  api.readFor.mockImplementation(async () => {
    api.notificationsFor.mockResolvedValue([{ ...note, readAt: "2026-12-08T20:05:00Z" }]);
    api.notificationsCountFor.mockResolvedValue({ count: 0 });
  });
  navigate.mockResolvedValue(undefined);
});
afterEach(cleanup);
function Target() {
  const { selection } = useNotificationNavigation();
  useNotificationFocus("/gerant");
  return (
    <>
      <span>{selection?.tab}</span>
      <article {...resourceAttributes("reservation", 7)}>Réservation ciblée</article>
    </>
  );
}
it("shows the header notification independently of a failed complaints request, clicks, reads and navigates", async () => {
  api.listComplaints.mockRejectedValue(new Error("Réclamations indisponibles"));
  render(
    <NotificationNavigationProvider>
      <NotificationBell role="gerant" />
      <CustomerMessages manager />
      <Target />
    </NotificationNavigationProvider>,
  );
  await screen.findByText("Réclamations indisponibles");
  fireEvent.click(await screen.findByRole("button", { name: "Notifications (1 non lues)" }));
  const card = screen.getByRole("button", { name: /Nouvelle réservation/ });
  expect(card).toHaveTextContent("08/12/2026 à 21:03");
  fireEvent.click(card);
  await waitFor(() => expect(api.readFor).toHaveBeenCalledWith("gerant", 1));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/gerant" }));
  expect(screen.getByText("Réservation ciblée")).toHaveClass("notification-focus");
  expect(screen.getByText("reservations")).toBeVisible();
  expect(screen.getByRole("button", { name: "Notifications (0 non lues)" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Nouvelle réservation/ })).toBeNull();
});
it("closes with Escape and restores trigger focus", async () => {
  render(<NotificationBell role="gerant" />);
  const trigger = await screen.findByRole("button", { name: "Notifications (1 non lues)" });
  fireEvent.click(trigger);
  expect(screen.getByRole("region", { name: "Notifications" })).toBeVisible();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("region", { name: "Notifications" })).toBeNull();
});
it("routes notification resources by role and does not offer unauthorized destinations", () => {
  expect(notificationDestination("gerant", note)).toMatchObject({
    path: "/gerant",
    tab: "reservations",
    id: "7",
  });
  expect(notificationDestination("barista", note)).toBeNull();
  expect(notificationDestination("guest", note)).toBeNull();
  expect(
    notificationDestination("gerant", {
      kind: "stock_low",
      resourceId: null,
      eventKey: "stock.12.p3",
    }),
  ).toMatchObject({ resource: "product", id: "p3" });
  expect(
    notificationDestination("serveur", {
      kind: "payment_requested",
      resourceId: 2,
      eventKey: "server.payment.request.5",
    }),
  ).toMatchObject({ resource: "payment", id: "2" });
  expect(
    notificationDestination("client", {
      kind: "receipt_created",
      resourceId: 4,
      eventKey: "receipt.created.8",
    }),
  ).toMatchObject({ tab: "paiements", receiptId: 8, id: "4" });
  expect(formatDateTime("2026-12-08T20:03:00Z")).toBe("08/12/2026 à 21:03");
});
it("marks all notifications read", async () => {
  render(<NotificationBell role="gerant" />);
  fireEvent.click(await screen.findByRole("button", { name: "Notifications (1 non lues)" }));
  fireEvent.click(screen.getByRole("button", { name: "Tout lire" }));
  await waitFor(() => expect(api.readFor).toHaveBeenCalledWith("gerant", undefined));
  await screen.findByRole("button", { name: "Notifications (0 non lues)" });
});

it("routes approval alerts to the precise manager or client resource, never to barista", () => {
  const n = { kind: "approval_requested", resourceId: 21, eventKey: "approval.request.21" };
  expect(notificationDestination("gerant", n)).toMatchObject({
    path: "/gerant",
    tab: "commandes",
    resource: "approval",
    id: "21",
  });
  expect(notificationDestination("barista", n)).toBeNull();
  expect(notificationDestination("client", { ...n, kind: "approval_approved" })).toMatchObject({
    path: "/client",
    tab: "commandes",
    resource: "approval",
    id: "21",
  });
});

it("deletes an individual notification and confirms a group deletion", async () => {
  api.deleteNotifications.mockImplementation(async () => {
    api.notificationsFor.mockResolvedValue([]);
    api.notificationsCountFor.mockResolvedValue({ count: 0 });
  });
  render(<NotificationBell role="gerant" />);
  fireEvent.click(await screen.findByRole("button", { name: "Notifications (1 non lues)" }));
  await screen.findByText("Nouvelle réservation");
  fireEvent.click(screen.getByRole("button", { name: "Supprimer la notification" }));
  await waitFor(() => expect(api.deleteNotifications).toHaveBeenCalledWith("gerant", 1));
  await screen.findByText("Aucune notification.");
  cleanup();
  api.notificationsFor.mockResolvedValue([note]);
  api.notificationsCountFor.mockResolvedValue({ count: 1 });
  render(<NotificationBell role="gerant" />);
  fireEvent.click(await screen.findByRole("button", { name: "Notifications (1 non lues)" }));
  fireEvent.click(screen.getByRole("button", { name: "Tout supprimer" }));
  expect(screen.getByRole("alertdialog")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));
  await waitFor(() => expect(api.deleteNotifications).toHaveBeenCalledWith("gerant", "all"));
});

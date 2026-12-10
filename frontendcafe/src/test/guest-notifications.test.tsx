import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GuestNotificationsProvider } from "@/lib/guest-notifications-provider";
import { useGuestNotifications } from "@/lib/guest-notifications";
import { NotificationBell } from "@/components/shared/NotificationBell";
const { api, store, navigate } = vi.hoisted(() => ({
  api: {
    findGuestReference: vi.fn(),
    guestComplaints: vi.fn(),
    trackGuestOrder: vi.fn(),
    guestOrderComplaints: vi.fn(),
    guestReceipts: vi.fn(),
    restoreGuestSession: vi.fn(),
    guestApproval: vi.fn(),
    saveGuestBooking: vi.fn(),
    saveGuestOrder: vi.fn(),
    clearGuestSession: vi.fn(),
  },
  store: {
    role: null as null | "client",
    authLoading: false,
    clearCart: vi.fn(),
    setOrders: vi.fn(),
  },
  navigate: vi.fn(),
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/lib/store", () => ({ useStore: () => store }));
vi.mock("@/hooks/use-live-updates", () => ({ useLiveUpdates: () => {} }));
vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
function Fixture() {
  const g = useGuestNotifications();
  return (
    <>
      <NotificationBell role="guest" />
      <button onClick={() => g.trackBooking({ reference: "SC-A", code: "ABCD234567" })}>
        Vérifier A
      </button>
      <button onClick={() => g.trackBooking({ reference: "SC-B", code: "BCDE345678" })}>
        Vérifier B
      </button>
      <button onClick={() => void g.refreshBooking()}>Actualiser</button>
      <button onClick={() => void g.refreshApproval()}>Actualiser demande</button>
      <button onClick={() => void g.quit()}>Quitter</button>
      <span>{g.bookingStatus?.status}</span>
    </>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  store.role = null;
  api.findGuestReference.mockResolvedValue({ reference: "SC-A", status: "en_attente" });
  api.guestComplaints.mockResolvedValue([]);
  api.restoreGuestSession.mockResolvedValue({ booking: null, order: null });
  api.guestApproval.mockResolvedValue({ approval: null });
  api.saveGuestBooking.mockResolvedValue({ ok: true });
  api.saveGuestOrder.mockResolvedValue({ ok: true });
  api.clearGuestSession.mockResolvedValue({ ok: true });
  navigate.mockResolvedValue(undefined);
  localStorage.clear();
});
afterEach(cleanup);
it("shows one guest bell only after a verified scope, updates status without remount, reads and navigates", async () => {
  const view = render(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  expect(screen.queryByRole("button", { name: /Notifications/ })).toBeNull();
  fireEvent.click(screen.getByText("Vérifier A"));
  await screen.findByRole("button", { name: "Notifications (1 non lues)" });
  api.findGuestReference.mockResolvedValue({ reference: "SC-A", status: "confirmee" });
  fireEvent.click(screen.getByText("Actualiser"));
  await screen.findByRole("button", { name: "Notifications (2 non lues)" });
  view.rerender(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Notifications (2 non lues)" }));
  fireEvent.click(screen.getByRole("button", { name: /Réservation : Confirmée/ }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/reservation" }));
  expect(screen.getByRole("button", { name: "Notifications (1 non lues)" })).toBeVisible();
  expect(localStorage.length).toBe(0);
});
it("clears the previous guest scope and ignores a stale response", async () => {
  let finish!: (v: unknown) => void;
  api.findGuestReference
    .mockImplementationOnce(() => new Promise((r) => (finish = r)))
    .mockResolvedValue({ reference: "SC-B", status: "confirmee" });
  render(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  fireEvent.click(screen.getByText("Vérifier A"));
  fireEvent.click(screen.getByText("Vérifier B"));
  await screen.findByRole("button", { name: "Notifications (1 non lues)" });
  await act(async () => finish({ reference: "SC-A", status: "en_attente" }));
  fireEvent.click(screen.getByRole("button", { name: "Notifications (1 non lues)" }));
  expect(screen.getByText("SC-B")).toBeVisible();
  expect(screen.queryByText("SC-A")).toBeNull();
});

it("restores a verified cookie scope and clears it, the cart and notification bell on quit", async () => {
  api.restoreGuestSession.mockResolvedValue({
    booking: { reference: "SC-A", code: "ABCD234567" },
    order: null,
  });
  render(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  await screen.findByRole("button", { name: "Notifications (1 non lues)" });
  expect(api.saveGuestBooking).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Quitter"));
  await waitFor(() => expect(screen.queryByRole("button", { name: /Notifications/ })).toBeNull());
  expect(api.clearGuestSession).toHaveBeenCalledTimes(1);
  expect(store.clearCart).toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
});
it("removes the persisted scope on terminal booking status without hiding the terminal message", async () => {
  render(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  fireEvent.click(screen.getByText("Vérifier A"));
  await waitFor(() => expect(api.saveGuestBooking).toHaveBeenCalled());
  api.findGuestReference.mockResolvedValue({ reference: "SC-A", status: "terminee" });
  fireEvent.click(screen.getByText("Actualiser"));
  await waitFor(() => expect(api.clearGuestSession).toHaveBeenCalledWith("booking"));
  expect(screen.getByText("terminee")).toBeVisible();
});

it("restores the private approval scope, shows its notification and follows a changed status without page reload", async () => {
  const pending = {
    id: 45,
    tableId: 3,
    tableNumber: 6,
    customerName: "Test",
    items: [],
    amount: 20,
    balance: 70,
    reason: "Plafond",
    status: "pending",
    expiresAt: "2026-12-08T20:10:00Z",
    createdAt: "2026-12-08T20:00:00Z",
    decidedAt: null,
    decisionReason: null,
  };
  api.guestApproval.mockResolvedValue({ approval: pending });
  render(
    <GuestNotificationsProvider>
      <Fixture />
    </GuestNotificationsProvider>,
  );
  await screen.findByRole("button", { name: "Notifications (1 non lues)" });
  api.guestApproval.mockResolvedValue({
    approval: { ...pending, status: "refused", decisionReason: "Test" },
  });
  fireEvent.click(screen.getByText("Actualiser demande"));
  fireEvent.click(await screen.findByRole("button", { name: "Notifications (2 non lues)" }));
  fireEvent.click(screen.getByRole("button", { name: /Commande refusée/ }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/menu" }));
  expect(localStorage.length).toBe(0);
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { BaristaBoard } from "@/routes/barista";
const { api, live } = vi.hoisted(() => ({
  api: { kitchen: vi.fn(), baristaNotificationCount: vi.fn(), getBaristaNotifications: vi.fn() },
  live: { refresh: undefined as (() => Promise<void>) | undefined },
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/hooks/use-live-updates", () => ({
  useLiveUpdates: (refresh: () => Promise<void>, enabled = true) => {
    if (enabled) live.refresh = refresh;
  },
}));
vi.mock("@/components/shared/RoleGuard", () => ({
  RoleGuard: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const order = (id: number, status: string, customerName: string) => ({
  id,
  reference: `CMD-${id}`,
  tableId: 99,
  tableNumber: 6,
  status,
  customerName,
  createdAt: new Date().toISOString(),
  items: [],
});
beforeEach(() => {
  vi.resetAllMocks();
  api.baristaNotificationCount.mockResolvedValue({ count: 0 });
  api.getBaristaNotifications.mockResolvedValue([]);
});
afterEach(cleanup);
it("shows names in each lane, actual table numbers, fallback and removes served orders", async () => {
  api.kitchen.mockResolvedValue([
    order(1, "en_attente", "Client Test"),
    order(2, "acceptee", "Guest Test"),
    order(3, "en_preparation", ""),
    order(4, "prete", "Prêt Test"),
    order(5, "prete", "Prêt Test"),
  ]);
  render(<BaristaBoard />);
  await screen.findByText("Client Test");
  expect(screen.getByText("Guest Test")).toBeVisible();
  expect(screen.getByText("Client anonyme")).toBeVisible();
  expect(screen.getAllByText("Prêt Test")).toHaveLength(2);
  expect(screen.queryByText("CMD-1")).toBeNull();
  expect(screen.getAllByText(/Table 6/).length).toBeGreaterThanOrEqual(3);
  expect(screen.queryByText(/Table 99/)).toBeNull();
  api.kitchen.mockResolvedValue([order(5, "prete", "Prêt Test")]);
  api.getBaristaNotifications.mockRejectedValue(new Error("Notifications indisponibles"));
  await act(async () => {
    await live.refresh?.();
  });
  await waitFor(() => expect(screen.getAllByText("Prêt Test")).toHaveLength(1));
  expect(screen.queryByText("Client Test")).toBeNull();
  expect(api.getBaristaNotifications).not.toHaveBeenCalled();
});

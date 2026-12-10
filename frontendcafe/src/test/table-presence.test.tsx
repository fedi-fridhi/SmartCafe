import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TablePresenceRequests } from "@/components/shared/TablePresenceRequests";
import { notificationDestination } from "@/lib/notification-navigation";
const { api, toast } = vi.hoisted(() => ({
  api: { pendingPresence: vi.fn(), decidePresence: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/hooks/use-live-updates", () => ({ useLiveUpdates: () => {} }));
vi.mock("sonner", () => ({ toast }));
const row = {
  id: 7,
  tableId: 6,
  tableNumber: 6,
  customerName: "Guest Test",
  email: "guest@example.test",
  createdAt: "2026-12-08T20:00:00Z",
};
beforeEach(() => {
  vi.resetAllMocks();
  api.pendingPresence.mockResolvedValue([row]);
});
afterEach(cleanup);
it.each([
  ["Accepter", true, "approved"],
  ["Refuser", false, "refused"],
] as const)("staff can %s directly, no email input required", async (label, accept, status) => {
  api.decidePresence.mockImplementation(async () => {
    api.pendingPresence.mockResolvedValue([]);
    return { status };
  });
  render(<TablePresenceRequests />);
  await screen.findByText("guest@example.test");
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: label }));
  await waitFor(() => expect(api.decidePresence).toHaveBeenCalledWith(7, accept));
  await screen.findByText("Aucune demande en attente.");
});
it("failed decision preserves pending request and permits retry", async () => {
  api.decidePresence.mockRejectedValue(new Error("Base de données temporairement occupée."));
  render(<TablePresenceRequests />);
  fireEvent.click(await screen.findByRole("button", { name: "Accepter" }));
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("Base de données temporairement occupée."),
  );
  expect(screen.getByText("guest@example.test")).toBeVisible();
  expect(screen.getByRole("button", { name: "Accepter" })).toBeEnabled();
});
it("notifications navigate only to authorized staff dashboards", () => {
  const note = {
    kind: "table_access_requested",
    eventKey: "table.access.7.serveur",
    resourceId: 7,
  };
  expect(notificationDestination("serveur", note)).toMatchObject({
    path: "/serveur",
    tab: "tables",
    resource: "table-access",
    id: "7",
  });
  expect(notificationDestination("gerant", note)).toMatchObject({
    path: "/gerant",
    tab: "tables",
    resource: "table-access",
    id: "7",
  });
  expect(notificationDestination("barista", note)).toBeNull();
  expect(notificationDestination("client", note)).toBeNull();
});

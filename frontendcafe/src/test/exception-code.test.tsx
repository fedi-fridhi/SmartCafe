import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApprovalStatusCard } from "@/components/shared/OrderApprovals";
import type { OrderApproval } from "@/services/api";
const { api } = vi.hoisted(() => ({
  api: { confirmApprovalCode: vi.fn(), cancelApproval: vi.fn() },
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/lib/store", () => ({
  useStore: () => ({ user: { id: 1, role: "client" } }),
  formatPrice: (x: number) => `${x} DT`,
}));
vi.mock("@/hooks/use-live-updates", () => ({ useLiveUpdates: () => {} }));
vi.mock("@/lib/guest-notifications", () => ({
  useGuestNotifications: () => ({ refreshApproval: async () => {} }),
}));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const row: OrderApproval = {
  id: 7,
  tableId: 1,
  tableNumber: 1,
  customerName: "Test",
  items: [{ productName: "Café", quantity: 1, unitPrice: 20, lineTotal: 20 }],
  amount: 20,
  balance: 61,
  reason: "Plafond",
  status: "pending",
  expiresAt: new Date(Date.now() + 600000).toISOString(),
  createdAt: new Date().toISOString(),
  decidedAt: null,
  decisionReason: null,
};
it("only asks for code after authorization and blocks submission until issuance and six digits", async () => {
  const view = render(<ApprovalStatusCard row={row} />);
  expect(screen.queryByRole("textbox", { name: /Code exceptionnel/ })).toBeNull();
  view.rerender(<ApprovalStatusCard row={{ ...row, status: "authorized", codeReady: false }} />);
  fireEvent.change(screen.getByRole("textbox", { name: /Code exceptionnel/ }), {
    target: { value: "123456" },
  });
  expect(screen.getByRole("button", { name: "Confirmer" })).toBeDisabled();
  view.rerender(<ApprovalStatusCard row={{ ...row, status: "authorized", codeReady: true }} />);
  api.confirmApprovalCode.mockResolvedValue({
    approval: { ...row, status: "approved", orderId: 12 },
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));
  await waitFor(() => expect(api.confirmApprovalCode).toHaveBeenCalledWith(7, "123456"));
  await screen.findByText(/transmise à la préparation/);
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CustomerMessages } from "@/components/shared/CustomerMessages";
import { apiFeedback } from "@/lib/api-feedback";
const { api } = vi.hoisted(() => ({
  api: {
    listComplaints: vi.fn(),
    createComplaint: vi.fn(),
    guestComplaints: vi.fn(),
    guestOrderComplaints: vi.fn(),
    sendGuestComplaint: vi.fn(),
    sendGuestOrderComplaint: vi.fn(),
    replyComplaint: vi.fn(),
    customerComplaintReply: vi.fn(),
  },
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/hooks/use-live-updates", () => ({ useLiveUpdates: () => {} }));
vi.mock("@/lib/guest-notifications", () => ({ useGuestNotifications: () => ({}) }));
vi.mock("@/lib/notification-navigation", () => ({
  useNotificationNavigation: () => ({ selection: null }),
  resourceAttributes: () => ({}),
  formatDateTime: (x: string) => x,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const row = {
  id: 31,
  reason: "SERVICE",
  subject: "ANCIEN SUJET",
  description: "Retard important",
  status: "OPEN",
  createdAt: "2026-12-09T12:00:00Z",
  respondedAt: null,
  response: null,
  replies: [],
};
beforeEach(() => {
  vi.resetAllMocks();
  api.listComplaints.mockResolvedValue([row]);
  api.guestComplaints.mockResolvedValue([row]);
  api.guestOrderComplaints.mockResolvedValue([row]);
});
afterEach(cleanup);
it("client: creates a complaint with reason and description only", async () => {
  render(<CustomerMessages />);
  await screen.findByText("Retard important", { selector: "p" });
  fireEvent.click(screen.getByRole("button", { name: "Nouvelle réclamation" }));
  expect(screen.queryByLabelText("Sujet")).toBeNull();
  expect(screen.queryByLabelText("Filtrer par statut")).toBeNull();
  fireEvent.change(screen.getByLabelText("Description détaillée"), {
    target: { value: "Service trop lent" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer au gérant" }));
  await waitFor(() =>
    expect(api.createComplaint).toHaveBeenCalledWith("Service trop lent", { reason: "SERVICE" }),
  );
});
it("guest: preserves private reference and sends no subject", async () => {
  render(<CustomerMessages booking={{ reference: "SC-TEST", code: "PRIVATE" }} />);
  await screen.findByText("Retard important", { selector: "p" });
  fireEvent.click(screen.getByRole("button", { name: "Nouvelle réclamation" }));
  fireEvent.change(screen.getByLabelText("Description détaillée"), {
    target: { value: "Service trop lent" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer au gérant" }));
  await waitFor(() =>
    expect(api.sendGuestComplaint).toHaveBeenCalledWith(
      "SC-TEST",
      "PRIVATE",
      "Service trop lent",
      "SERVICE",
    ),
  );
});
it("guest order: preserves tracking credentials", async () => {
  const tracking = { guestName: "Test", trackingToken: "PRIVATE" };
  render(<CustomerMessages guestOrder={tracking} />);
  await screen.findByText("Retard important", { selector: "p" });
  fireEvent.click(screen.getByRole("button", { name: "Nouvelle réclamation" }));
  fireEvent.change(screen.getByLabelText("Description détaillée"), {
    target: { value: "Service trop lent" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer au gérant" }));
  await waitFor(() =>
    expect(api.sendGuestOrderComplaint).toHaveBeenCalledWith(
      tracking,
      "Service trop lent",
      "SERVICE",
    ),
  );
});
it("manager: responds without status and searches by reason", async () => {
  render(<CustomerMessages manager />);
  await screen.findByText("Retard important", { selector: "p" });
  expect(screen.queryByText("ANCIEN SUJET")).toBeNull();
  expect(screen.queryByLabelText("Statut")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Rechercher une réclamation" }), {
    target: { value: "qualite" },
  });
  expect(screen.getByRole("button", { name: /Réclamation #31/ })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Votre réponse"), {
    target: { value: "Nous sommes désolés." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer la réponse" }));
  await waitFor(() => expect(api.replyComplaint).toHaveBeenCalledWith(31, "Nous sommes désolés."));
});
it("translates validation and hides unknown technical payloads", () => {
  expect(apiFeedback(400, { message: "email must be an email" })).toContain("adresse email valide");
  expect(apiFeedback(400, { message: "Code invalide, expiré ou bloqué." })).toContain(
    "incorrect ou a expiré",
  );
  expect(apiFeedback(500, { message: "SELECT password FROM users" })).not.toContain("SELECT");
  expect(apiFeedback(400, { message: "Un détail privé secret abc123" })).not.toContain("abc123");
});

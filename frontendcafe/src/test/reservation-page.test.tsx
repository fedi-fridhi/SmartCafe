import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ReservationPage } from "@/routes/reservation";

const { api, store, live } = vi.hoisted(() => ({
  api: {
    getTables: vi.fn(),
    getAvailability: vi.fn(),
    reservationConfig: vi.fn(),
    requestGuestEmail: vi.fn(),
    verifyGuestEmail: vi.fn(),
    createReservation: vi.fn(),
    findGuestReference: vi.fn(),
  },
  live: {
    refresh: undefined as (() => void) | undefined,
    tracking: undefined as (() => void | Promise<void>) | undefined,
  },
  store: {
    role: null as "client" | null,
    user: null as { email: string } | null,
    authLoading: false,
  },
}));
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/lib/store", () => ({ useStore: () => store }));
vi.mock("@/hooks/use-live-updates", () => ({
  useLiveUpdates: (refresh: () => void, enabled = true, scope?: unknown) => {
    if (enabled) {
      if (scope) live.tracking = refresh;
      else live.refresh = refresh;
    }
  },
}));
vi.mock("@/components/shared/CustomerMessages", () => ({ CustomerMessages: () => null }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
const table = {
  id: 1,
  tableNumber: 1,
  capacity: 4,
  zone: "Salle",
  status: "libre",
  cleanliness: "propre",
  layoutX: null,
  layoutY: null,
  tableShape: "rectangulaire",
};
const proof = "a".repeat(64);
const selectTable = async () => {
  const t = await screen.findByRole("button", { name: /Table 1, 4 places, disponible/ });
  await waitFor(() => expect(t).toBeEnabled());
  fireEvent.click(t);
};
const form = () => within(screen.getByRole("complementary", { name: "Formulaire de réservation" }));
const confirm = () => form().getByRole("button", { name: "Confirmer ma demande" });
async function fillGuest(name = "Chedi Ben Ali") {
  await selectTable();
  fireEvent.change(form().getByLabelText("Nom complet"), { target: { value: name } });
  fireEvent.change(form().getByLabelText("Adresse e-mail"), {
    target: { value: "guest@example.test" },
  });
  fireEvent.change(form().getByLabelText("Téléphone"), { target: { value: "22334455" } });
  fireEvent.click(await form().findByRole("button", { name: "Envoyer un code par e-mail" }));
  await waitFor(() => expect(api.requestGuestEmail).toHaveBeenCalled());
  fireEvent.change(form().getByLabelText("Code e-mail"), { target: { value: "123456" } });
  fireEvent.click(form().getByRole("button", { name: "Vérifier le code" }));
  await form().findByText("Adresse vérifiée pour cette réservation.");
}
beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  live.refresh = undefined;
  live.tracking = undefined;
  store.role = null;
  store.user = null;
  store.authLoading = false;
  api.getTables.mockResolvedValue([table]);
  api.getAvailability.mockResolvedValue([table]);
  api.findGuestReference.mockResolvedValue({
    reference: "SC-TEST42",
    status: "en_attente",
    startsAt: new Date(Date.now() + 86400000).toISOString(),
  });
  api.reservationConfig.mockResolvedValue({ emailVerificationRequired: true });
  api.requestGuestEmail.mockResolvedValue({ ok: true });
  api.verifyGuestEmail.mockResolvedValue({ proof });
});
afterEach(cleanup);
describe("Reservation page: real React form, mocked API", () => {
  it("explains an invalid guest name after verification; preserves error, table and proof on retry", async () => {
    api.createReservation
      .mockRejectedValueOnce(new Error("Erreur récupérable"))
      .mockResolvedValueOnce({
        reference: "SC-TEST42",
        guestCode: "ABCD234567",
        status: "en_attente",
      });
    render(<ReservationPage />);
    await fillGuest("Chedi");
    expect(confirm()).toBeDisabled();
    expect(form().getByText("Indiquez votre nom et votre prénom.")).toBeVisible();
    fireEvent.change(form().getByLabelText("Nom complet"), { target: { value: "Chedi Ben Ali" } });
    expect(confirm()).toBeEnabled();
    fireEvent.click(confirm());
    await form().findByText("Erreur récupérable");
    await waitFor(() => expect(confirm()).toBeEnabled());
    expect(form().getByText("Erreur récupérable")).toBeVisible();
    expect(form().getByText("Adresse vérifiée pour cette réservation.")).toBeVisible();
    expect(api.createReservation).toHaveBeenCalledWith(
      expect.objectContaining({ emailProof: proof, tableId: 1, visitorName: "Chedi Ben Ali" }),
    );
    fireEvent.click(confirm());
    await screen.findByText("Réservation enregistrée !");
    expect(api.createReservation).toHaveBeenCalledTimes(2);
    expect(api.createReservation.mock.calls[1]?.[0].emailProof).toBe(proof);
  });
  it("keeps the server error and requires a new table only when the old table is no longer free", async () => {
    api.createReservation.mockImplementation(async () => {
      api.getAvailability.mockResolvedValue([]);
      throw new Error("Table déjà réservée");
    });
    render(<ReservationPage />);
    await fillGuest();
    fireEvent.click(confirm());
    await form().findByText("Table déjà réservée");
    await waitFor(() =>
      expect(form().getByText("Sélectionnez une table disponible sur le plan.")).toBeVisible(),
    );
    expect(confirm()).toBeDisabled();
    expect(form().getByText("Table déjà réservée")).toBeVisible();
    expect(form().getByText("Adresse vérifiée pour cette réservation.")).toBeVisible();
  });
  it("allows a verified guest to submit while a same-slot refresh is pending", async () => {
    api.createReservation.mockResolvedValue({
      reference: "SC-REFRESH42",
      guestCode: "ABCD234567",
      status: "en_attente",
    });
    render(<ReservationPage />);
    await fillGuest();
    expect(confirm()).toBeEnabled();
    let resolveAvailability!: (tables: (typeof table)[]) => void;
    api.getAvailability.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAvailability = resolve;
        }),
    );
    act(() => {
      live.refresh?.();
      live.refresh?.();
      live.refresh?.();
    });
    expect(confirm()).toBeEnabled(); // previous version disables the button here
    fireEvent.click(confirm());
    await screen.findByText("Réservation enregistrée !");
    expect(api.createReservation).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveAvailability([table]);
    });
  });
  it("keeps table and email proof on an unavailable API then recovers on refresh", async () => {
    render(<ReservationPage />);
    await fillGuest();
    api.getAvailability.mockRejectedValueOnce(new Error("Réseau indisponible"));
    act(() => live.refresh?.());
    await waitFor(() => expect(confirm()).toBeDisabled());
    expect(form().getByText("Réseau indisponible")).toBeVisible();
    expect(form().getByText("Adresse vérifiée pour cette réservation.")).toBeVisible();
    act(() => live.refresh?.());
    await waitFor(() => expect(confirm()).toBeEnabled());
    expect(form().getByText("Table T1")).toBeVisible();
  });
  it("does not advertise a verified email for a malformed proof", async () => {
    api.verifyGuestEmail.mockResolvedValue({ proof: "invalid" });
    render(<ReservationPage />);
    await selectTable();
    fireEvent.change(form().getByLabelText("Nom complet"), { target: { value: "Chedi Ben Ali" } });
    fireEvent.change(form().getByLabelText("Adresse e-mail"), {
      target: { value: "guest@example.test" },
    });
    fireEvent.change(form().getByLabelText("Téléphone"), { target: { value: "22334455" } });
    fireEvent.change(form().getByLabelText("Code e-mail"), { target: { value: "123456" } });
    fireEvent.click(form().getByRole("button", { name: "Vérifier le code" }));
    await form().findByText(/Réponse de vérification invalide/);
    expect(confirm()).toBeDisabled();
    expect(api.createReservation).not.toHaveBeenCalled();
  });
  it("updates the private booking status dynamically after confirmation", async () => {
    api.createReservation.mockResolvedValue({
      reference: "SC-TEST42",
      guestCode: "ABCD234567",
      status: "en_attente",
    });
    render(<ReservationPage />);
    await fillGuest();
    fireEvent.click(confirm());
    await screen.findByText("Réservation enregistrée !");
    expect(screen.getByText(/Code privé :/)).toBeVisible();
    api.findGuestReference.mockResolvedValue({
      reference: "SC-TEST42",
      status: "confirmee",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
    });
    await act(async () => {
      await live.tracking?.();
    });
    expect(screen.getByText("Réservation SC-TEST42 : Confirmée.")).toBeVisible();
    expect(screen.queryByText(/Le gérant doit encore la confirmer/)).not.toBeInTheDocument();
  });
  it("requires a new proof when the email is edited", async () => {
    render(<ReservationPage />);
    await fillGuest();
    expect(confirm()).toBeEnabled();
    fireEvent.change(form().getByLabelText("Adresse e-mail"), {
      target: { value: "other@example.test" },
    });
    expect(confirm()).toBeDisabled();
    expect(form().getByText("Vérifiez votre adresse e-mail.")).toBeVisible();
    expect(api.createReservation).not.toHaveBeenCalled();
  });
  it("uses the authenticated client email without requiring a guest proof", async () => {
    store.role = "client";
    store.user = { email: "client@example.test" };
    api.createReservation.mockResolvedValue({ reference: "SC-CLIENT42", status: "en_attente" });
    render(<ReservationPage />);
    await selectTable();
    fireEvent.change(form().getByLabelText("Nom complet"), { target: { value: "Client Test" } });
    expect(form().getByLabelText("Adresse e-mail")).toHaveValue("client@example.test");
    expect(confirm()).toBeEnabled();
    fireEvent.click(confirm());
    await screen.findByText("Réservation enregistrée !");
    expect(api.createReservation).toHaveBeenCalledWith(
      expect.objectContaining({ email: "client@example.test", tableId: 1 }),
    );
    expect(api.createReservation.mock.calls[0]?.[0]).not.toHaveProperty("emailProof");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Role } from "@/data/mock";
import { PaymentChoice } from "@/components/shared/PaymentChoice";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { SessionLayout } from "@/components/layout/SessionLayout";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { staffRedirect, staffDashboard } from "@/lib/role-routing";
import { cashBreakdown, parseMoney, tipCents } from "@/lib/payment-money";
const store = vi.hoisted(() => ({
  role: null as Role | null,
  authLoading: false,
  cart: [],
  logout: vi.fn(),
  path: "/menu",
}));
vi.mock("@/lib/store", () => ({
  useStore: () => store,
  formatPrice: (n: number) => `${n.toFixed(2)} DT`,
}));
vi.mock("@/components/shared/NotificationBell", () => ({
  NotificationBell: () => <span>Notifications</span>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: ({ to }: { to: string }) => <div data-testid="redirect">{to}</div>,
  useNavigate: () => vi.fn(),
  useLocation: () => store.path,
  Outlet: () => <div data-testid="outlet">Page content</div>,
}));
afterEach(() => {
  cleanup();
  store.role = null;
  store.authLoading = false;
  store.path = "/menu";
});
describe("Staff isolation", () => {
  it.each([
    ["gerant", "/gerant"],
    ["admin", "/gerant"],
    ["barista", "/barista"],
    ["serveur", "/serveur"],
  ] as const)("redirects %s away from all other pages", (role, home) => {
    expect(staffDashboard(role)).toBe(home);
    expect(staffRedirect(role, home)).toBeNull();
    for (const path of [
      "/",
      "/menu",
      "/reservation",
      "/connexion",
      "/suivi",
      "/client",
      "/gerant",
      "/barista",
      "/serveur",
    ].filter((p) => p !== home))
      expect(staffRedirect(role, path)).toBe(home);
    store.role = role;
    render(<SiteHeader />);
    expect(
      screen.queryByRole("link", { name: /Menu|Réserver|Accueil|Suivi/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Déconnexion" })).toBeInTheDocument();
  });
  it("root layout does not mount a public outlet during session restoration or redirect", () => {
    store.role = "barista";
    store.authLoading = true;
    const view = render(<SessionLayout />);
    expect(screen.queryByTestId("outlet")).not.toBeInTheDocument();
    store.authLoading = false;
    view.rerender(<SessionLayout />);
    expect(screen.getByTestId("redirect")).toHaveTextContent("/barista");
    expect(screen.queryByTestId("outlet")).not.toBeInTheDocument();
    store.path = "/barista";
    view.rerender(<SessionLayout />);
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Menu" })).not.toBeInTheDocument();
    store.role = null;
    store.path = "/menu";
    view.rerender(<SessionLayout />);
    expect(screen.getByRole("link", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByTestId("outlet")).toBeInTheDocument();
  });
  it("does not allow a server into the kitchen", () => {
    store.role = "serveur";
    render(
      <RoleGuard role="barista">
        <span>Kitchen private</span>
      </RoleGuard>,
    );
    expect(screen.queryByText("Kitchen private")).not.toBeInTheDocument();
    expect(screen.getByTestId("redirect")).toHaveTextContent("/serveur");
  });
  it("waits for auth before rendering protected content", () => {
    store.role = "barista";
    store.authLoading = true;
    render(
      <RoleGuard role="barista">
        <span>Kitchen private</span>
      </RoleGuard>,
    );
    expect(screen.queryByText("Kitchen private")).not.toBeInTheDocument();
  });
  it.each([null, "client"] as const)("keeps public navigation for %s", (role) => {
    store.role = role;
    expect(staffRedirect(role, "/menu")).toBeNull();
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Réserver" })).toBeInTheDocument();
  });
});
describe("Free amount tip and money", () => {
  it("handles zero and two decimals and rejects negative, exponent, precision and overflow", () => {
    expect(tipCents("", 2500)).toBe(0);
    expect(tipCents("2,25", 2500)).toBe(225);
    expect(parseMoney("0.01")).toBe(1);
    for (const invalid of ["-1", "1.234", "1e2", "NaN", "1000000", "Infinity"])
      expect(tipCents(invalid, 2500)).toBeNull();
    expect(tipCents("999999", 2500)).toBeNull();
    expect(tipCents("25.01", 2500)).toBeNull();
  });
  it("computes principal, tip, change and partial payments without double counting", () => {
    expect(cashBreakdown(3000, 300, 2500, false)).toEqual({
      principal: 2500,
      tip: 300,
      total: 2800,
      change: 200,
      remaining: 0,
    });
    expect(cashBreakdown(1200, 200, 2500, false)).toEqual({
      principal: 1000,
      tip: 200,
      total: 1200,
      change: 0,
      remaining: 1500,
    });
    expect(cashBreakdown(3000, 300, 2500, true)).toBeNull();
    expect(cashBreakdown(2800, 300, 2500, true)?.total).toBe(2800);
  });
  it("uses outstanding balance, not original total, and submits a free amount in CASH", async () => {
    const request = vi.fn().mockResolvedValue({});
    render(<PaymentChoice total={25} paid={5} onRequest={request} />);
    const input = screen.getByRole("textbox", { name: "Pourboire (DT)" });
    expect(input).toHaveValue("0");
    fireEvent.change(input, { target: { value: "3.25" } });
    expect(screen.getByText("23.25 DT")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Espèces" }));
    fireEvent.click(screen.getByRole("button", { name: "Payer en espèces" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("CASH", 3.25));
  });
  it("blocks invalid tips and repeated submission while pending", async () => {
    let done!: () => void;
    const request = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          done = resolve;
        }),
    );
    render(<PaymentChoice total={25} onRequest={request} />);
    const input = screen.getByRole("textbox");
    const button = screen.getByRole("button", { name: "Payer par carte (TPE)" });
    fireEvent.change(input, { target: { value: "-1" } });
    expect(button).toBeDisabled();
    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("CARD_TPE", 2);
    done();
    await waitFor(() => expect(button).toBeEnabled());
  });
});

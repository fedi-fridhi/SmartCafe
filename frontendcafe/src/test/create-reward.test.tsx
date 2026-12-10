import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CreateRewardForm } from "@/components/shared/CreateRewardForm";
import { api } from "@/services/api";
const create = vi.hoisted(() => vi.fn());
vi.mock("@/services/api", () => ({ api: { createReward: create } }));
beforeEach(() => {
  create.mockReset();
});
afterEach(cleanup);
function fill() {
  fireEvent.change(screen.getByLabelText("Nom"), { target: { value: " Café offert " } });
  fireEvent.change(screen.getByLabelText("Coût en points"), { target: { value: "25" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Un espresso" } });
}
it("creates a reward using the existing API contract and refreshes the list", async () => {
  create.mockResolvedValue({ id: 1 });
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<CreateRewardForm onCreated={refresh} />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Créer une récompense" }));
  await screen.findByRole("status");
  expect(api.createReward).toHaveBeenCalledWith({
    name: "Café offert",
    description: "Un espresso",
    pointsCost: 25,
  });
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Nom")).toHaveValue("");
});
it("keeps input on API rejection and does not refresh", async () => {
  create.mockRejectedValue(new Error("Accès refusé"));
  const refresh = vi.fn();
  render(<CreateRewardForm onCreated={refresh} />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Créer une récompense" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Accès refusé");
  expect(screen.getByLabelText("Nom")).toHaveValue(" Café offert ");
  expect(refresh).not.toHaveBeenCalled();
});
it("rejects whitespace-only names without calling the API", async () => {
  render(<CreateRewardForm onCreated={vi.fn()} />);
  fill();
  fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "   " } });
  fireEvent.click(screen.getByRole("button", { name: "Créer une récompense" }));
  await screen.findByRole("alert");
  expect(create).not.toHaveBeenCalled();
});
it("blocks repeat submission while the request is pending", async () => {
  let resolve!: (value: unknown) => void;
  create.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  render(<CreateRewardForm onCreated={vi.fn().mockResolvedValue(undefined)} />);
  fill();
  const button = screen.getByRole("button", { name: "Créer une récompense" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(create).toHaveBeenCalledTimes(1);
  resolve({ id: 1 });
  await waitFor(() => expect(screen.getByRole("status")).toBeVisible());
});

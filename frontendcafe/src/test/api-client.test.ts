import { describe, expect, it, vi, afterEach } from "vitest";
import { api } from "@/services/api";

describe("API client methods", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("calls physical TPE payment request, server confirmation, and barista notification routes", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: "COMPLETED", count: 2, updated: 2 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await api.requestTpePayment(42, "CARD_TPE", 2.5);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/payments/request"),
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );

    await api.confirmTpePayment(7, "TPE-9911");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/payments/7/confirm"),
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );

    await api.baristaNotificationCount();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/barista/notifications/unread-count"),
      expect.objectContaining({ credentials: "include" }),
    );
  });
  it("posts reward creation to the manager loyalty endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 1 }) });
    vi.stubGlobal("fetch", fetchMock);
    const reward = { name: "Café offert", description: "Espresso", pointsCost: 25 };
    await api.createReward(reward);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/loyalty/rewards"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify(reward),
      }),
    );
  });
});

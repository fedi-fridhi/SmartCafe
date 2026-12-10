import { describe, it, expect } from "vitest";
import { reviewPayment } from "../lib/payment-money";
describe("reviewPayment 049", () => {
  it("keeps tender separate from principal and tip", () =>
    expect(reviewPayment("25", "3", "50", 2500, false)).toEqual({
      principal: 2500,
      tip: 300,
      total: 2800,
      received: 5000,
      change: 2200,
      remaining: 0,
    }));
  it("does not silently convert insufficient tender to partial payment", () =>
    expect(reviewPayment("25", "3", "20", 2500, false)).toBeNull());
  it("supports a deliberate partial payment", () =>
    expect(reviewPayment("15", "2", "20", 4000, false)?.remaining).toBe(2500));
  it("TPE ignores cash field and counts tip only once", () =>
    expect(reviewPayment("25", "3", "50", 2500, true)).toEqual({
      principal: 2500,
      tip: 300,
      total: 2800,
      received: 2800,
      change: 0,
      remaining: 0,
    }));
  it("rejects invalid and excessive amounts", () => {
    for (const amount of ["NaN", "-1", "25.001", "26", ""])
      expect(reviewPayment(amount, "0", "50", 2500, false)).toBeNull();
  });
});

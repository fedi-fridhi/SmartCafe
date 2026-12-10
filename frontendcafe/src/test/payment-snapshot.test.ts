import { describe, it, expect } from "vitest";
import { samePaymentSnapshot } from "@/lib/payment-money";
const base = { id: 1, total: 25, paidAmount: 0, paymentStatus: "non_paye", status: "servie" };
describe("payment review snapshot", () => {
  it("preserves review only for an unchanged financial snapshot", () => {
    expect(samePaymentSnapshot(base, { ...base })).toBe(true);
    expect(samePaymentSnapshot(base, { ...base, paidAmount: 15, paymentStatus: "partiel" })).toBe(
      false,
    );
    expect(samePaymentSnapshot(base, { ...base, paidAmount: 25, paymentStatus: "paye" })).toBe(
      false,
    );
    expect(samePaymentSnapshot(base, { ...base, total: 26 })).toBe(false);
    expect(samePaymentSnapshot(base, { ...base, id: 2 })).toBe(false);
  });
});

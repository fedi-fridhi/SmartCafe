import { describe, expect, it } from "vitest";
import { reservationBlockReason, normalizeVisitorName } from "@/lib/reservation-form";

const valid = () => ({
  authLoading: false,
  submitting: false,
  loading: false,
  availabilityError: null,
  startsAt: new Date(Date.now() + 86400000).toISOString(),
  selectedId: 1,
  availableIds: new Set([1]),
  name: "Chedi Ben Ali",
  email: "guest@example.test",
  phone: "22 334 455",
  guest: true,
  emailRequired: true,
  emailProof: "a".repeat(64),
  emailBusy: false,
});
describe("Reservation submit validation", () => {
  it("enables a verified guest with a valid table", () =>
    expect(reservationBlockReason(valid())).toBeNull());
  it("rejects a single name with an explicit reason", () =>
    expect(reservationBlockReason({ ...valid(), name: "Chedi" })).toContain("prénom"));
  it("normalizes whitespace like the backend", () =>
    expect(normalizeVisitorName("  Chedi   Ben Ali ")).toBe("Chedi Ben Ali"));
  it("does not enable an unverified or busy guest", () => {
    expect(reservationBlockReason({ ...valid(), emailProof: "" })).toContain(
      "Vérifiez votre adresse",
    );
    expect(reservationBlockReason({ ...valid(), emailBusy: true })).toContain("en cours");
  });
  it("preserves the availability error and explains an unavailable table", () => {
    expect(reservationBlockReason({ ...valid(), availabilityError: "API indisponible" })).toBe(
      "API indisponible",
    );
    expect(reservationBlockReason({ ...valid(), availableIds: new Set<number>() })).toContain(
      "table disponible",
    );
  });
  it("allows a logged-in client without guest proof or phone", () =>
    expect(
      reservationBlockReason({
        ...valid(),
        guest: false,
        emailRequired: null,
        emailProof: "",
        phone: "",
      }),
    ).toBeNull());
  it("prevents double-submit and invalid date", () => {
    expect(reservationBlockReason({ ...valid(), submitting: true })).toContain("Enregistrement");
    expect(reservationBlockReason({ ...valid(), startsAt: "" })).toContain("futur");
  });
});

import { describe, expect, it } from "vitest";
import { aIsoUtc } from "./fechas";

describe("aIsoUtc", () => {
  it("devuelve ISO 8601 en UTC aunque la fecha se cree con otra zona", () => {
    expect(aIsoUtc(new Date("2026-12-10T10:30:00+01:00"))).toBe("2026-12-10T09:30:00.000Z");
  });
});

import { describe, expect, it } from "vitest";
import { aManana, posponer } from "./posponer";

// TZ=Europe/Madrid. Jueves 10 dic 2026, 12:00.
const ahora = new Date("2026-12-10T12:00:00+01:00");
const madrid = (local: string) => new Date(`${local}+01:00`).toISOString();

describe("posponer", () => {
  it("+10 min desde ahora", () => {
    expect(posponer(ahora, 10)).toEqual({ snoozed_until: madrid("2026-12-10T12:10:00") });
  });
});

describe("aManana", () => {
  it("con hora: mañana a la misma hora", () => {
    expect(aManana({ due_at: madrid("2026-12-10T09:30:00"), has_time: true }, ahora)).toEqual({
      due_at: madrid("2026-12-11T09:30:00"),
      snoozed_until: null,
    });
  });

  it("es mañana respecto a hoy, aunque la fecha fuera de hace días", () => {
    expect(aManana({ due_at: madrid("2026-12-05T18:00:00"), has_time: true }, ahora).due_at).toBe(
      madrid("2026-12-11T18:00:00"),
    );
  });

  it("sin hora: mañana, sin hora", () => {
    expect(aManana({ due_at: madrid("2026-12-10T00:00:00"), has_time: false }, ahora).due_at).toBe(
      madrid("2026-12-11T00:00:00"),
    );
  });
});

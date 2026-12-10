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
  const nueve = { h: 9, m: 0 };

  it("mañana a la hora de las opciones", () => {
    expect(aManana(ahora, nueve)).toEqual({ due_at: madrid("2026-12-11T09:00:00"), has_time: true, snoozed_until: null });
  });

  it("respeta la hora configurada", () => {
    expect(aManana(ahora, { h: 7, m: 45 }).due_at).toBe(madrid("2026-12-11T07:45:00"));
  });

  it("es mañana respecto a hoy, aunque fuera de madrugada", () => {
    expect(aManana(new Date("2026-12-10T00:30:00+01:00"), nueve).due_at).toBe(madrid("2026-12-11T09:00:00"));
  });
});

import { describe, expect, it } from "vitest";
import { describirAtraso, describirCuando, describirDia, describirDiaPasado } from "./formato";

// TZ=Europe/Madrid. Jueves 10 dic 2026, 12:00.
const ahora = new Date("2026-12-10T12:00:00+01:00");
const madrid = (local: string) => new Date(`${local}+01:00`).toISOString();

describe("describirCuando", () => {
  it.each([
    [madrid("2026-12-10T16:00:00"), true, "Hoy 16:00"],
    [madrid("2026-12-11T00:00:00"), false, "Mañana"],
    [madrid("2026-12-11T10:00:00"), true, "Mañana 10:00"],
    [madrid("2026-12-09T00:00:00"), false, "Ayer"],
    [madrid("2026-12-14T09:00:00"), true, "Lunes 09:00"],
    [madrid("2026-12-24T00:00:00"), false, "24 dic"],
    [madrid("2027-01-15T00:00:00"), false, "15 ene 2027"],
    // Medianoche en Madrid sigue siendo "mañana" aunque en UTC sea aún hoy.
    ["2026-12-10T23:00:00.000Z", false, "Mañana"],
  ])("%s (con hora: %s) → %s", (due_at, has_time, esperado) => {
    expect(describirCuando(due_at, has_time, ahora)).toBe(esperado);
  });
});

describe("describirDia", () => {
  it("día de la semana, día y mes", () => {
    expect(describirDia(ahora)).toBe("Jueves, 10 dic");
  });
});

describe("describirDiaPasado", () => {
  it("Hoy, Ayer y luego la fecha", () => {
    expect(describirDiaPasado(new Date("2026-12-10T08:00:00+01:00"), ahora)).toBe("Hoy");
    expect(describirDiaPasado(new Date("2026-12-09T23:30:00+01:00"), ahora)).toBe("Ayer");
    expect(describirDiaPasado(new Date("2026-12-07T10:00:00+01:00"), ahora)).toBe("Lunes, 7 dic");
  });
});

describe("describirAtraso", () => {
  it("ayer, el día de la semana corto y luego la fecha", () => {
    expect(describirAtraso("2026-12-09T17:00:00.000Z", ahora)).toBe("ayer");
    expect(describirAtraso("2026-12-07T09:00:00.000Z", ahora)).toBe("lun");
    expect(describirAtraso("2026-11-28T09:00:00.000Z", ahora)).toBe("28 nov");
  });
});

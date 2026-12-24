import { describe, expect, it } from "vitest";
import { CAPAS, halosDelHistorial, trazosDe } from "./halo";
import type { Item } from "./item";

// TZ=Europe/Madrid (vite.config.ts).
const hecho = (id: string, completed_at: string, important = false): Item => ({
  id,
  title: id,
  notes: null,
  due_at: null,
  has_time: false,
  tz: "Europe/Madrid",
  important,
  insistent: false,
  rrule: null,
  series_due_at: null,
  series_has_time: null,
  previous_id: null,
  snoozed_until: null,
  remind_before_min: null,
  completed_at: new Date(completed_at).toISOString(),
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  deleted_at: null,
});

describe("trazosDe", () => {
  it("mediodía arriba, las 18 a la derecha, medianoche abajo", () => {
    const giros = trazosDe([
      hecho("a", "2026-12-10T00:00:00+01:00"),
      hecho("b", "2026-12-10T12:00:00+01:00"),
      hecho("c", "2026-12-10T18:00:00+01:00"),
    ]).map((t) => t.giro);
    expect(giros).toEqual([0.5, 0, 0.25]);
  });

  it("lo hecho casi a la vez se apila en capas, con tope", () => {
    const seguidos = Array.from({ length: 6 }, (_, i) => hecho(String(i), `2026-12-10T10:0${i}:00+01:00`));
    expect(trazosDe(seguidos).map((t) => t.capa)).toEqual([0, 1, 2, 3, CAPAS - 1, CAPAS - 1]);
  });

  it("también al cruzar el mediodía (0 y 1 son el mismo punto)", () => {
    const capas = trazosDe([
      hecho("a", "2026-12-10T11:50:00+01:00"),
      hecho("b", "2026-12-10T12:05:00+01:00"),
    ]).map((t) => t.capa);
    expect(capas).toEqual([0, 1]);
  });

  it("lo importante queda marcado", () => {
    expect(trazosDe([hecho("a", "2026-12-10T10:00:00+01:00", true)])[0].importante).toBe(true);
  });
});

describe("halosDelHistorial", () => {
  it("30 días, el último hoy, cada cosa en su día local", () => {
    const halos = halosDelHistorial(
      [hecho("ayer", "2026-12-09T23:59:00+01:00"), hecho("hoy", "2026-12-10T00:01:00+01:00")],
      new Date("2026-12-10T12:00:00+01:00"),
    );
    expect(halos).toHaveLength(30);
    expect(halos.slice(-3).map((h) => [h.dia, h.trazos.map((t) => t.id)])).toEqual([
      ["2026-12-08", []],
      ["2026-12-09", ["ayer"]],
      ["2026-12-10", ["hoy"]],
    ]);
  });
});

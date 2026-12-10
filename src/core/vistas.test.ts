import { describe, expect, it } from "vitest";
import type { Item } from "./item";
import { diaDeCompletado, esAtrasado, itemsDeBandeja, itemsDeHoy, itemsHechos, itemsProximos } from "./vistas";

// Los tests corren con TZ=Europe/Madrid (vite.config.ts). Hoy = 10 dic 2026, 12:00 en Madrid.
const ahora = new Date("2026-12-10T12:00:00+01:00");

let n = 0;
function item(campos: Partial<Item>): Item {
  n++;
  return {
    id: `id-${n}`,
    title: `item ${n}`,
    notes: null,
    due_at: null,
    has_time: false,
    tz: "Europe/Madrid",
    important: false,
    insistent: false,
    rrule: null,
    snoozed_until: null,
    completed_at: null,
    created_at: `2026-12-01T00:00:${String(n).padStart(2, "0")}.000Z`,
    updated_at: "2026-12-01T00:00:00.000Z",
    deleted_at: null,
    ...campos,
  };
}

// Medianoche local de Madrid expresada en UTC.
const ayerSinHora = item({ title: "ayer sin hora", due_at: "2026-12-08T23:00:00.000Z" });
const ayerConHora = item({ title: "ayer 18:00", due_at: "2026-12-09T17:00:00.000Z", has_time: true });
const hoySinHora = item({ title: "hoy sin hora", due_at: "2026-12-09T23:00:00.000Z" });
const hoy0930 = item({ title: "hoy 9:30", due_at: "2026-12-10T08:30:00.000Z", has_time: true });
const hoy2330 = item({ title: "hoy 23:30", due_at: "2026-12-10T22:30:00.000Z", has_time: true });
const mananaSinHora = item({ title: "mañana", due_at: "2026-12-10T23:00:00.000Z" });
const lunes0900 = item({ title: "lunes 9:00", due_at: "2026-12-14T08:00:00.000Z", has_time: true });
const bandejaVieja = item({ title: "bandeja vieja" });
const bandejaNueva = item({ title: "bandeja nueva" });
const hecha = item({ title: "hecha", completed_at: "2026-12-10T10:00:00.000Z" });
const borrada = item({ title: "borrada", deleted_at: "2026-12-10T10:00:00.000Z" });
const hoyHecha = item({ title: "hoy hecha", due_at: hoy0930.due_at, has_time: true, completed_at: "x" });

const todos = [
  lunes0900, mananaSinHora, hoySinHora, hoy2330, bandejaNueva, hoy0930, ayerConHora,
  hecha, ayerSinHora, borrada, bandejaVieja, hoyHecha,
];

describe("itemsDeHoy", () => {
  it("ordena atrasadas → con hora → sin hora y deja fuera lo de otros días", () => {
    expect(itemsDeHoy(todos, ahora).map((i) => i.title)).toEqual([
      "ayer sin hora",
      "ayer 18:00",
      "hoy 9:30",
      "hoy 23:30",
      "hoy sin hora",
    ]);
  });

  it("una hora de hoy ya pasada no es atrasada", () => {
    expect(esAtrasado(hoy0930, ahora)).toBe(false);
    expect(esAtrasado(ayerConHora, ahora)).toBe(true);
  });

  it("lo completado no cuenta como atrasado", () => {
    expect(esAtrasado({ ...ayerSinHora, completed_at: "2026-12-10T08:00:00.000Z" }, ahora)).toBe(false);
  });
});

describe("itemsDeBandeja", () => {
  it("solo pendientes sin fecha, lo más reciente arriba", () => {
    expect(itemsDeBandeja(todos).map((i) => i.title)).toEqual(["bandeja nueva", "bandeja vieja"]);
  });
});

describe("itemsProximos", () => {
  it("pendientes de mañana en adelante, en orden cronológico", () => {
    const futuraHecha = { ...lunes0900, id: "otra", completed_at: "2026-12-10T10:00:00.000Z" };
    expect(itemsProximos([...todos, futuraHecha], ahora).map((i) => i.title)).toEqual(["mañana", "lunes 9:00"]);
  });
});

describe("itemsHechos", () => {
  const anoche = item({ title: "anoche", completed_at: "2026-12-09T22:30:00.000Z" }); // 23:30 del 9 en Madrid
  const viejo = item({ title: "hace 40 días", completed_at: "2026-10-31T10:00:00.000Z" });
  const limite = item({ title: "hace 29 días", completed_at: "2026-11-10T23:00:00.000Z" }); // 11 nov, 00:00 Madrid
  const borradaHecha = item({ title: "borrada hecha", completed_at: "2026-12-10T09:00:00.000Z", deleted_at: "x" });

  it("lo completado de los últimos 30 días, lo más reciente arriba", () => {
    expect(itemsHechos([...todos, anoche, viejo, limite, borradaHecha], ahora).map((i) => i.title)).toEqual([
      "hecha",
      "anoche",
      "hace 29 días",
    ]);
  });

  it("agrupa por día local", () => {
    expect(diaDeCompletado(anoche)).toBe("2026-12-09");
    expect(diaDeCompletado(hecha)).toBe("2026-12-10");
  });
});

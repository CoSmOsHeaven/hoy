import { describe, expect, it } from "vitest";
import type { Item } from "./item";
import { diaDeCompletado, esAtrasado, indiceDeAhora, itemsDeHoy, itemsHechos, itemsProximos, yaPaso } from "./vistas";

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
    series_due_at: null,
    series_has_time: null,
    previous_id: null,
    snoozed_until: null,
    remind_before_min: null,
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
  it("ordena atrasadas → con hora → sin hora → sin fecha y deja fuera lo de otros días", () => {
    expect(itemsDeHoy(todos, ahora).map((i) => i.title)).toEqual([
      "ayer sin hora",
      "ayer 18:00",
      "hoy 9:30",
      "hoy 23:30",
      "hoy sin hora",
      "bandeja nueva",
      "bandeja vieja",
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

describe("ahora en la lista de Hoy", () => {
  const hoy1500 = item({ title: "hoy 15:00", due_at: "2026-12-10T14:00:00.000Z", has_time: true });

  it("va antes de lo primero con hora que aún no ha llegado", () => {
    const lista = [ayerConHora, hoy0930, hoy1500, hoy2330, hoySinHora, bandejaNueva];
    expect(indiceDeAhora(lista, ahora)).toBe(2);
  });

  it("si ya pasó todo lo que tiene hora, va justo después", () => {
    const lista = [ayerConHora, hoy0930, hoySinHora];
    expect(indiceDeAhora(lista, ahora)).toBe(2);
  });

  it("sin nada con hora hoy no hay marcador (lo atrasado no cuenta)", () => {
    expect(indiceDeAhora([ayerConHora, hoySinHora, bandejaNueva], ahora)).toBeNull();
    expect(indiceDeAhora([], ahora)).toBeNull();
  });

  it("yaPaso: con hora, de hoy y anterior a ahora", () => {
    expect(yaPaso(hoy0930, ahora)).toBe(true);
    expect(yaPaso(hoy1500, ahora)).toBe(false);
    expect(yaPaso(ayerConHora, ahora)).toBe(false);
    expect(yaPaso(hoySinHora, ahora)).toBe(false);
  });
});

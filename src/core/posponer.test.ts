import { describe, expect, it } from "vitest";
import { OPCIONES_POR_DEFECTO } from "./opciones";
import { aEstaHora, aManana, masTardeHoy, mover, posponer, serieDe } from "./posponer";

// TZ=Europe/Madrid. Jueves 10 dic 2026, 12:00.
const ahora = new Date("2026-12-10T12:00:00+01:00");
const madrid = (local: string) => new Date(`${local}+01:00`).toISOString();

describe("posponer", () => {
  it("+10 min desde ahora", () => {
    expect(posponer(ahora, 10)).toEqual({ snoozed_until: madrid("2026-12-10T12:10:00") });
  });
});

type ConFecha = Parameters<typeof mover>[0];
const item = (due: string | null, has_time = false, rrule: string | null = null): ConFecha => ({
  due_at: due && madrid(due),
  has_time,
  rrule,
  series_due_at: null,
  series_has_time: null,
});

describe("aManana", () => {
  const nueve = { h: 9, m: 0 };
  const sinSerie = { series_due_at: null, series_has_time: null };

  it("mañana a la hora de las opciones", () => {
    expect(aManana(item(null), ahora, nueve)).toEqual({
      due_at: madrid("2026-12-11T09:00:00"),
      has_time: true,
      snoozed_until: null,
      ...sinSerie,
    });
    expect(aManana(item(null), ahora, { h: 7, m: 45 }).due_at).toBe(madrid("2026-12-11T07:45:00"));
  });

  it("es mañana respecto a hoy, aunque fuera de madrugada", () => {
    expect(aManana(item(null), new Date("2026-12-10T00:30:00+01:00"), nueve).due_at).toBe(madrid("2026-12-11T09:00:00"));
  });

  it("lo que se repite recuerda cuándo tocaba, aunque se mueva dos veces", () => {
    const gimnasio = item("2026-12-10T19:00:00", true, "FREQ=WEEKLY;BYDAY=TH");
    const una = { ...gimnasio, ...aManana(gimnasio, ahora, nueve) };
    const dos = { ...una, ...aManana(una, new Date("2026-12-11T12:00:00+01:00"), nueve) };
    expect(dos.due_at).toBe(madrid("2026-12-12T09:00:00"));
    expect(serieDe(dos)).toEqual({ due_at: gimnasio.due_at, has_time: true });
  });
});

describe("más tarde hoy, desde el aviso", () => {
  const a = (hora: string) => masTardeHoy(new Date(`2026-12-10T${hora}:00+01:00`), OPCIONES_POR_DEFECTO);

  it("la tarde, la noche si ya ha pasado, y luego nada", () => {
    expect(a("09:00")).toBe("tarde");
    expect(a("15:59")).toBe("tarde");
    expect(a("16:00")).toBe("noche");
    expect(a("21:00")).toBeNull();
  });

  it("pasa a hoy a esa hora, quita lo pospuesto y no rompe la serie", () => {
    const ayer = item("2026-12-09T10:00:00", true, "FREQ=DAILY");
    expect(aEstaHora(ayer, ahora, { h: 16, m: 0 })).toEqual({
      due_at: madrid("2026-12-10T16:00:00"),
      has_time: true,
      snoozed_until: null,
      series_due_at: ayer.due_at,
      series_has_time: true,
    });
  });
});

describe("mover", () => {
  const a = (de: ConFecha, texto: string) => mover(de, texto, ahora, OPCIONES_POR_DEFECTO);
  const hoy1730 = item("2026-12-10T17:30:00", true);

  it.each<[string, ConFecha, string, string, boolean]>([
    ["con solo el día mantiene la hora", hoy1730, "el lunes", "2026-12-14T17:30:00", true],
    ["también con mañana", hoy1730, "mañana", "2026-12-11T17:30:00", true],
    ["sin hora, mañana es a las 9", item("2026-12-10T00:00:00"), "mañana", "2026-12-11T09:00:00", true],
    ["día y hora", hoy1730, "viernes 10:00", "2026-12-11T10:00:00", true],
    ["con solo la hora mantiene el día futuro", item("2026-12-14T09:00:00", true), "a las 18", "2026-12-14T18:00:00", true],
    ["con solo la hora, lo atrasado pasa a hoy", item("2026-12-08T09:00:00", true), "a las 18", "2026-12-10T18:00:00", true],
    ["relativo a ahora aunque sea de otro día", item("2026-12-14T09:00:00", true), "en 2 horas", "2026-12-10T14:00:00", true],
    ["hoy, con su hora ya pasada: sin hora", item("2026-12-08T09:00:00", true), "hoy", "2026-12-10T00:00:00", false],
    ["lo que no tenía fecha", item(null), "el sábado", "2026-12-12T00:00:00", false],
    ["el viernes que viene con hora", hoy1730, "el viernes que viene a las 18:30", "2026-12-11T18:30:00", true],
    ["el lunes que viene sin hora", hoy1730, "el lunes que viene", "2026-12-14T17:30:00", true],
    ["esta noche", hoy1730, "esta noche", "2026-12-10T21:00:00", true],
  ])("%s", (_, de, texto, esperado, has_time) => {
    expect(a(de, texto)?.campos).toMatchObject({ due_at: madrid(esperado), has_time, snoozed_until: null });
  });

  it("no mueve si no lo entiende o si sobra texto", () => {
    for (const texto of ["", "patata", "viernes mejor", "viernes !"]) expect(a(hoy1730, texto)).toBeNull();
  });

  it("lo que se repite se mueve solo esta vez", () => {
    const gimnasio = item("2026-12-10T19:00:00", true, "FREQ=WEEKLY;BYDAY=TH");
    const m = a(gimnasio, "viernes")!;
    expect(m.campos).toMatchObject({ due_at: madrid("2026-12-11T19:00:00"), series_due_at: gimnasio.due_at, series_has_time: true });
    expect(m.campos.rrule).toBeUndefined();
    expect(m.respuesta).toContain("solo esta vez");
  });

  it("escribir una repetición cambia la serie y mantiene su hora", () => {
    const movido = { ...item("2026-12-11T09:00:00", true, "FREQ=WEEKLY;BYDAY=TH"), series_due_at: madrid("2026-12-10T19:00:00"), series_has_time: true };
    expect(a(movido, "cada martes")?.campos).toEqual({
      due_at: madrid("2026-12-15T19:00:00"),
      has_time: true,
      snoozed_until: null,
      series_due_at: null,
      series_has_time: null,
      rrule: "FREQ=WEEKLY;BYDAY=TU",
    });
  });

  it("el preaviso se mantiene si no se dice otro", () => {
    expect(a(hoy1730, "viernes")!.campos).not.toHaveProperty("remind_before_min");
    const m = a(hoy1730, "viernes, avisa 10 min antes")!;
    expect(m.campos).toMatchObject({ due_at: madrid("2026-12-11T17:30:00"), remind_before_min: 10 });
    expect(m.respuesta).toContain("avisa 10 min antes");
  });

  it("solo el preaviso no toca la fecha ni la serie", () => {
    const gimnasio = item("2026-12-10T19:00:00", true, "FREQ=WEEKLY;BYDAY=TH");
    const misma = { due_at: gimnasio.due_at, has_time: true, snoozed_until: null, series_due_at: null, series_has_time: null };
    expect(a(gimnasio, "avisa una hora antes")).toEqual({ campos: { ...misma, remind_before_min: 60 }, respuesta: ["Hoy 19:00", "avisa 1 h antes"] });
    expect(a(gimnasio, "sin preaviso")).toEqual({ campos: { ...misma, remind_before_min: null }, respuesta: ["Hoy 19:00", "sin preaviso"] });
    expect(a(item("2026-12-10T00:00:00"), "avisa 10 min antes")).toBeNull();
  });

  it("sin fecha", () => {
    expect(a(hoy1730, "sin fecha")).toMatchObject({ campos: { due_at: null, has_time: false, rrule: null } });
  });
});

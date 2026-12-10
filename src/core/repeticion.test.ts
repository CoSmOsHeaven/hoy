import { describe, expect, it } from "vitest";
import {
  aRrule,
  deRrule,
  describirRepeticion,
  primeraOcurrencia,
  siguienteOcurrencia,
  type Regla,
} from "./repeticion";

// TZ=Europe/Madrid. Jueves 10 dic 2026, 12:00.
const ahora = new Date("2026-12-10T12:00:00+01:00");
const local = (texto: string, desfase = "+01:00") => new Date(`${texto}${desfase}`);

const diaria: Regla = { freq: "DAILY" };
const lunes: Regla = { freq: "WEEKLY", dias: ["MO"] };
const lunesYJueves: Regla = { freq: "WEEKLY", dias: ["TH", "MO"] };
const el31: Regla = { freq: "MONTHLY", diaDelMes: 31 };

describe("RRULE", () => {
  it("ida y vuelta", () => {
    for (const regla of [diaria, lunes, { freq: "MONTHLY", diaDelMes: 15 } as Regla]) {
      expect(deRrule(aRrule(regla))).toEqual(regla);
    }
  });

  it("los días salen en orden de semana", () => {
    expect(aRrule(lunesYJueves)).toBe("FREQ=WEEKLY;BYDAY=MO,TH");
  });

  it("lo que no cubre la v1 no se entiende", () => {
    expect(deRrule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO")).toBeNull();
    expect(deRrule("FREQ=YEARLY")).toBeNull();
    expect(deRrule("FREQ=WEEKLY")).toBeNull();
    expect(deRrule("tontería")).toBeNull();
  });

  it("acepta el prefijo RRULE: y minúsculas", () => {
    expect(deRrule("RRULE:freq=weekly;byday=mo")).toEqual(lunes);
  });
});

describe("primeraOcurrencia", () => {
  it("con hora: la primera que no ha pasado", () => {
    expect(primeraOcurrencia(diaria, ahora, { h: 9, m: 0 })).toEqual(local("2026-12-11T09:00:00"));
    expect(primeraOcurrencia(diaria, ahora, { h: 18, m: 0 })).toEqual(local("2026-12-10T18:00:00"));
    expect(primeraOcurrencia(lunes, ahora, { h: 9, m: 0 })).toEqual(local("2026-12-14T09:00:00"));
  });

  it("sin hora: hoy vale", () => {
    expect(primeraOcurrencia(diaria, ahora, null)).toEqual(local("2026-12-10T00:00:00"));
    expect(primeraOcurrencia(lunesYJueves, ahora, null)).toEqual(local("2026-12-10T00:00:00"));
  });

  it("mensual: se salta los meses sin ese día", () => {
    expect(primeraOcurrencia(el31, ahora, null)).toEqual(local("2026-12-31T00:00:00"));
    expect(primeraOcurrencia(el31, local("2027-02-01T12:00:00"), null)).toEqual(local("2027-03-31T00:00:00", "+02:00"));
  });
});

describe("siguienteOcurrencia", () => {
  it("cada lunes 9:00, completado el lunes → el lunes siguiente", () => {
    const anterior = local("2026-12-14T09:00:00");
    expect(siguienteOcurrencia(lunes, anterior, true, local("2026-12-14T09:05:00"))).toEqual(local("2026-12-21T09:00:00"));
  });

  it("completado antes de tiempo → la siguiente a esa, no la misma", () => {
    const anterior = local("2026-12-14T09:00:00");
    expect(siguienteOcurrencia(lunes, anterior, true, ahora)).toEqual(local("2026-12-21T09:00:00"));
  });

  it("lunes y jueves: del lunes pasa al jueves", () => {
    expect(siguienteOcurrencia(lunesYJueves, local("2026-12-14T00:00:00"), false, local("2026-12-14T10:00:00"))).toEqual(
      local("2026-12-17T00:00:00"),
    );
  });

  it("con retraso: no recupera las perdidas, salta a la próxima que no ha pasado", () => {
    // Diaria a las 9:00 de hace tres días, completada hoy a las 12:00 → mañana a las 9:00.
    expect(siguienteOcurrencia(diaria, local("2026-12-07T09:00:00"), true, ahora)).toEqual(local("2026-12-11T09:00:00"));
    // Sin hora, la de hoy aún vale.
    expect(siguienteOcurrencia(diaria, local("2026-12-07T00:00:00"), false, ahora)).toEqual(local("2026-12-10T00:00:00"));
  });

  it("mantiene la hora local al cambiar de hora (domingo 28 mar 2027)", () => {
    expect(siguienteOcurrencia(diaria, local("2027-03-27T09:00:00"), true, local("2027-03-27T09:30:00"))).toEqual(
      local("2027-03-28T09:00:00", "+02:00"),
    );
  });
});

describe("describirRepeticion", () => {
  it.each<[Regla, string]>([
    [diaria, "Cada día"],
    [lunes, "Cada lunes"],
    [lunesYJueves, "Cada lunes y jueves"],
    [{ freq: "WEEKLY", dias: ["FR", "MO", "WE"] }, "Cada lunes, miércoles y viernes"],
    [{ freq: "WEEKLY", dias: ["MO", "TU", "WE", "TH", "FR"] }, "Entre semana"],
    [{ freq: "WEEKLY", dias: ["SU", "SA"] }, "Fines de semana"],
    [{ freq: "MONTHLY", diaDelMes: 15 }, "Cada mes, el 15"],
  ])("%o → %s", (regla, texto) => {
    expect(describirRepeticion(regla)).toBe(texto);
  });
});

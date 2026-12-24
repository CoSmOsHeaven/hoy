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

  it("con intervalo", () => {
    expect(aRrule({ ...lunes, cada: 2 })).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO");
    for (const regla of [{ ...lunes, cada: 2 }, { ...diaria, cada: 3 }, { freq: "HOURLY", cada: 8 }, { ...el31, cada: 6 }] as Regla[]) {
      expect(deRrule(aRrule(regla))).toEqual(regla);
    }
    expect(deRrule("FREQ=DAILY;INTERVAL=1")).toEqual(diaria);
  });

  it("lo que no se cubre no se entiende", () => {
    expect(deRrule("FREQ=DAILY;INTERVAL=0")).toBeNull();
    expect(deRrule("FREQ=DAILY;INTERVAL=9999")).toBeNull();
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

describe("siguienteOcurrencia con intervalo", () => {
  it("cada 3 días, y con retraso mantiene el ritmo", () => {
    const regla: Regla = { ...diaria, cada: 3 };
    const anterior = local("2026-12-10T00:00:00");
    expect(siguienteOcurrencia(regla, anterior, false, ahora)).toEqual(local("2026-12-13T00:00:00"));
    expect(siguienteOcurrencia(regla, anterior, false, local("2026-12-14T10:00:00"))).toEqual(local("2026-12-16T00:00:00"));
  });

  it("cada 2 semanas, también cruzando el cambio de hora", () => {
    const regla: Regla = { ...lunes, cada: 2 };
    expect(siguienteOcurrencia(regla, local("2026-12-14T09:00:00"), true, local("2026-12-14T09:05:00"))).toEqual(local("2026-12-28T09:00:00"));
    expect(siguienteOcurrencia(regla, local("2027-03-22T09:00:00"), true, local("2027-03-22T09:05:00"))).toEqual(
      local("2027-04-05T09:00:00", "+02:00"),
    );
  });

  it("cada 2 semanas, lunes y jueves: primero acaba la semana", () => {
    const regla: Regla = { ...lunesYJueves, cada: 2 };
    expect(siguienteOcurrencia(regla, local("2026-12-14T00:00:00"), false, local("2026-12-14T10:00:00"))).toEqual(local("2026-12-17T00:00:00"));
    expect(siguienteOcurrencia(regla, local("2026-12-17T00:00:00"), false, local("2026-12-17T10:00:00"))).toEqual(local("2026-12-28T00:00:00"));
  });

  it("cada 2 meses el 31 se salta los que no lo tienen", () => {
    expect(siguienteOcurrencia({ ...el31, cada: 2 }, local("2026-12-31T00:00:00"), false, local("2026-12-31T10:00:00"))).toEqual(
      local("2027-08-31T00:00:00", "+02:00"),
    );
  });

  it("cada 8 horas: la siguiente del horario, no 8 horas después de completar", () => {
    const regla: Regla = { freq: "HOURLY", cada: 8 };
    expect(siguienteOcurrencia(regla, local("2026-12-10T08:00:00"), true, local("2026-12-10T09:30:00"))).toEqual(local("2026-12-10T16:00:00"));
    expect(siguienteOcurrencia(regla, local("2026-12-10T08:00:00"), true, local("2026-12-11T01:00:00"))).toEqual(local("2026-12-11T08:00:00"));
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
    [{ ...lunes, cada: 2 }, "Cada 2 semanas, el lunes"],
    [{ ...lunesYJueves, cada: 2 }, "Cada 2 semanas, lunes y jueves"],
    [{ ...diaria, cada: 3 }, "Cada 3 días"],
    [{ freq: "HOURLY", cada: 8 }, "Cada 8 horas"],
    [{ ...el31, cada: 6 }, "Cada 6 meses, el 31"],
  ])("%o → %s", (regla, texto) => {
    expect(describirRepeticion(regla)).toBe(texto);
  });
});

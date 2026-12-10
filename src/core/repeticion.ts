// Repetición: la regla se guarda como RRULE de iCal ("FREQ=WEEKLY;BYDAY=MO,TH"), que entienden
// Postgres, el móvil y los calendarios. La v1 cubre lo básico (docs/producto.md):
// diaria, semanal con días concretos y mensual un día del mes.
// Las fechas se calculan en hora local: "cada lunes 9:00" son las 9:00 aquí, también con cambio de hora.

import type { Hora } from "./opciones";

/** Días de la semana en iCal, en el orden de Date.getDay() (0 = domingo). */
export const DIAS_ICAL = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type DiaIcal = (typeof DIAS_ICAL)[number];

export type Regla =
  | { freq: "DAILY" }
  | { freq: "WEEKLY"; dias: DiaIcal[] }
  | { freq: "MONTHLY"; diaDelMes: number };

/** Orden de la semana empezando en lunes, para escribir y describir. */
const SEMANA: DiaIcal[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const ordenar = (dias: DiaIcal[]) => SEMANA.filter((d) => dias.includes(d));

export function aRrule(regla: Regla): string {
  switch (regla.freq) {
    case "DAILY":
      return "FREQ=DAILY";
    case "WEEKLY":
      return `FREQ=WEEKLY;BYDAY=${ordenar(regla.dias).join(",")}`;
    case "MONTHLY":
      return `FREQ=MONTHLY;BYMONTHDAY=${regla.diaDelMes}`;
  }
}

/** RRULE → Regla. null si no es una de las que cubre la v1. */
export function deRrule(rrule: string): Regla | null {
  const partes = Object.fromEntries(
    rrule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((p) => p.split("=").map((s) => s.trim().toUpperCase())),
  );
  if (partes.INTERVAL && partes.INTERVAL !== "1") return null;
  if (partes.FREQ === "DAILY") return { freq: "DAILY" };
  if (partes.FREQ === "WEEKLY") {
    const dias = (partes.BYDAY ?? "").split(",").filter((d: string) => (DIAS_ICAL as readonly string[]).includes(d));
    return dias.length ? { freq: "WEEKLY", dias: ordenar(dias) } : null;
  }
  if (partes.FREQ === "MONTHLY") {
    const dia = Number(partes.BYMONTHDAY);
    return Number.isInteger(dia) && dia >= 1 && dia <= 31 ? { freq: "MONTHLY", diaDelMes: dia } : null;
  }
  return null;
}

function encaja(regla: Regla, dia: Date): boolean {
  switch (regla.freq) {
    case "DAILY":
      return true;
    case "WEEKLY":
      return regla.dias.includes(DIAS_ICAL[dia.getDay()]);
    case "MONTHLY":
      // Los meses sin ese día (31 de abril) se saltan, como en iCal.
      return dia.getDate() === regla.diaDelMes;
  }
}

/** Medianoche local del día de `fecha`. */
const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());

/** Primer día desde `desde` (incluido) que encaja con la regla, a `hora`, y que `vale` acepta. */
function buscar(regla: Regla, desde: Date, hora: Hora | null, vale: (fecha: Date) => boolean): Date {
  for (let i = 0; i < 800; i++) {
    const fecha = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + i, hora?.h ?? 0, hora?.m ?? 0);
    if (encaja(regla, fecha) && vale(fecha)) return fecha;
  }
  throw new Error(`Sin ocurrencias para ${aRrule(regla)}`);
}

/**
 * Primera ocurrencia al crear. Con hora, la primera que aún no ha pasado;
 * sin hora, vale hoy ("cada día comprar pan" a las 15:00 empieza hoy).
 */
export function primeraOcurrencia(regla: Regla, ahora: Date, hora: Hora | null): Date {
  return buscar(regla, ahora, hora, (fecha) => (hora ? fecha > ahora : true));
}

/**
 * Ocurrencia que sigue a una completada: posterior a su día y que no haya pasado ya.
 * Si se completa con retraso no se crean las que se perdieron: se salta a la siguiente que toca.
 */
export function siguienteOcurrencia(regla: Regla, anterior: Date, conHora: boolean, ahora: Date): Date {
  const hora = conHora ? { h: anterior.getHours(), m: anterior.getMinutes() } : null;
  const manana = new Date(anterior.getFullYear(), anterior.getMonth(), anterior.getDate() + 1);
  const hoy = inicioDelDia(ahora);
  return buscar(regla, manana, hora, (fecha) => (hora ? fecha > ahora : fecha >= hoy));
}

const NOMBRES: Record<DiaIcal, string> = {
  MO: "lunes",
  TU: "martes",
  WE: "miércoles",
  TH: "jueves",
  FR: "viernes",
  SA: "sábado",
  SU: "domingo",
};

/** "Cada día", "Cada lunes y jueves", "Entre semana", "Fines de semana", "Cada mes, el 15". */
export function describirRepeticion(regla: Regla): string {
  switch (regla.freq) {
    case "DAILY":
      return "Cada día";
    case "MONTHLY":
      return `Cada mes, el ${regla.diaDelMes}`;
    case "WEEKLY": {
      const dias = ordenar(regla.dias);
      const clave = dias.join(",");
      if (clave === "MO,TU,WE,TH,FR") return "Entre semana";
      if (clave === "SA,SU") return "Fines de semana";
      if (dias.length === 7) return "Cada día";
      const nombres = dias.map((d) => NOMBRES[d]);
      const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
      return `Cada ${lista}`;
    }
  }
}

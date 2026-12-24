// Repetición: la regla se guarda como RRULE de iCal ("FREQ=WEEKLY;BYDAY=MO,TH"), que entienden
// Postgres, el móvil y los calendarios. Cubre lo básico (docs/producto.md): cada N horas,
// diaria, semanal con días concretos y mensual un día del mes, todas con intervalo ("cada 2 semanas").
// Las fechas se calculan en hora local: "cada lunes 9:00" son las 9:00 aquí, también con cambio de hora.

import { diasEntre } from "./formato";
import type { Hora } from "./opciones";

/** Días de la semana en iCal, en el orden de Date.getDay() (0 = domingo). */
export const DIAS_ICAL = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type DiaIcal = (typeof DIAS_ICAL)[number];

/** `cada` es el intervalo ("cada 2 semanas" → 2). Si falta, es 1. */
export type Regla =
  | { freq: "HOURLY"; cada?: number }
  | { freq: "DAILY"; cada?: number }
  | { freq: "WEEKLY"; dias: DiaIcal[]; cada?: number }
  | { freq: "MONTHLY"; diaDelMes: number; cada?: number };

/** Intervalos que se admiten: de sobra para el uso real y acotan la búsqueda de ocurrencias. */
export const INTERVALO_MAXIMO: Record<Regla["freq"], number> = { HOURLY: 72, DAILY: 365, WEEKLY: 52, MONTHLY: 24 };

/** Orden de la semana empezando en lunes, para escribir y describir. */
const SEMANA: DiaIcal[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const ordenar = (dias: DiaIcal[]) => SEMANA.filter((d) => dias.includes(d));

export function aRrule(regla: Regla): string {
  const intervalo = regla.cada && regla.cada > 1 ? `;INTERVAL=${regla.cada}` : "";
  switch (regla.freq) {
    case "HOURLY":
    case "DAILY":
      return `FREQ=${regla.freq}${intervalo}`;
    case "WEEKLY":
      return `FREQ=WEEKLY${intervalo};BYDAY=${ordenar(regla.dias).join(",")}`;
    case "MONTHLY":
      return `FREQ=MONTHLY${intervalo};BYMONTHDAY=${regla.diaDelMes}`;
  }
}

/** RRULE → Regla. null si no es una de las que cubre la app. */
export function deRrule(rrule: string): Regla | null {
  const partes = Object.fromEntries(
    rrule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((p) => p.split("=").map((s) => s.trim().toUpperCase())),
  );
  const intervalo = Number(partes.INTERVAL ?? 1);
  const maximo = INTERVALO_MAXIMO[partes.FREQ as Regla["freq"]] ?? 0;
  if (!Number.isInteger(intervalo) || intervalo < 1 || intervalo > maximo) return null;
  const cada = intervalo > 1 ? { cada: intervalo } : {};
  if (partes.FREQ === "HOURLY" || partes.FREQ === "DAILY") return { freq: partes.FREQ, ...cada };
  if (partes.FREQ === "WEEKLY") {
    const dias = (partes.BYDAY ?? "").split(",").filter((d: string) => (DIAS_ICAL as readonly string[]).includes(d));
    return dias.length ? { freq: "WEEKLY", dias: ordenar(dias), ...cada } : null;
  }
  if (partes.FREQ === "MONTHLY") {
    const dia = Number(partes.BYMONTHDAY);
    return Number.isInteger(dia) && dia >= 1 && dia <= 31 ? { freq: "MONTHLY", diaDelMes: dia, ...cada } : null;
  }
  return null;
}

/** Lunes de la semana de `fecha`. */
const lunesDe = (fecha: Date) =>
  new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - ((fecha.getDay() + 6) % 7));

/** Si `dia` cae en un intervalo que toca, contando desde `ancla` (una ocurrencia de la serie). */
function tocaElIntervalo(regla: Regla, ancla: Date, dia: Date): boolean {
  const cada = regla.cada ?? 1;
  switch (regla.freq) {
    case "HOURLY":
      return true; // no se calcula por días: ver siguienteOcurrencia
    case "DAILY":
      return diasEntre(ancla, dia) % cada === 0;
    case "WEEKLY":
      return (diasEntre(lunesDe(ancla), lunesDe(dia)) / 7) % cada === 0;
    case "MONTHLY":
      return ((dia.getFullYear() - ancla.getFullYear()) * 12 + dia.getMonth() - ancla.getMonth()) % cada === 0;
  }
}

function encaja(regla: Regla, dia: Date): boolean {
  switch (regla.freq) {
    case "HOURLY":
    case "DAILY":
      return true;
    case "WEEKLY":
      return regla.dias.includes(DIAS_ICAL[dia.getDay()]);
    case "MONTHLY":
      // Los meses sin ese día (31 de abril) se saltan, como en iCal.
      return dia.getDate() === regla.diaDelMes;
  }
}

const MS_POR_HORA = 3_600_000;

/** Medianoche local del día de `fecha`. */
const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());

/** Primer día desde `desde` (incluido) que encaja con la regla, a `hora`, y que `vale` acepta. */
function buscar(regla: Regla, desde: Date, hora: Hora | null, vale: (fecha: Date) => boolean): Date {
  // Más de 8 años: el peor caso es el 29 de febrero cada 12 meses.
  for (let i = 0; i < 4000; i++) {
    const fecha = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + i, hora?.h ?? 0, hora?.m ?? 0);
    if (encaja(regla, fecha) && vale(fecha)) return fecha;
  }
  throw new Error(`Sin ocurrencias para ${aRrule(regla)}`);
}

/**
 * Primera ocurrencia al crear. Con hora, la primera que aún no ha pasado;
 * sin hora, vale hoy ("cada día comprar pan" a las 15:00 empieza hoy).
 * El intervalo se cuenta a partir de ella. "Cada N horas" sin hora empieza dentro de N.
 */
export function primeraOcurrencia(regla: Regla, ahora: Date, hora: Hora | null): Date {
  if (regla.freq === "HOURLY" && !hora) {
    const primera = new Date(ahora.getTime() + (regla.cada ?? 1) * MS_POR_HORA);
    primera.setSeconds(0, 0);
    return primera;
  }
  return buscar(regla, ahora, hora, (fecha) => (hora ? fecha > ahora : true));
}

/**
 * Ocurrencia que sigue a una completada: posterior a su día y que no haya pasado ya.
 * Si se completa con retraso no se crean las que se perdieron: se salta a la siguiente que toca.
 * `anterior` es cuándo tocaba según la serie, no a dónde se movió (ver serieDe en posponer.ts).
 */
export function siguienteOcurrencia(regla: Regla, anterior: Date, conHora: boolean, ahora: Date): Date {
  if (regla.freq === "HOURLY") {
    const paso = (regla.cada ?? 1) * MS_POR_HORA;
    const saltos = Math.max(1, Math.floor((ahora.getTime() - anterior.getTime()) / paso) + 1);
    return new Date(anterior.getTime() + saltos * paso);
  }
  const hora = conHora ? { h: anterior.getHours(), m: anterior.getMinutes() } : null;
  const manana = new Date(anterior.getFullYear(), anterior.getMonth(), anterior.getDate() + 1);
  const hoy = inicioDelDia(ahora);
  return buscar(
    regla,
    manana,
    hora,
    (fecha) => tocaElIntervalo(regla, anterior, fecha) && (hora ? fecha > ahora : fecha >= hoy),
  );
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

/** "lunes, miércoles y viernes", en orden de semana. */
function enumerar(dias: DiaIcal[]): string {
  const nombres = ordenar(dias).map((d) => NOMBRES[d]);
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
}

/** "Cada 2 semanas, el lunes", "Cada día", "Cada lunes y jueves", "Entre semana", "Fines de semana", "Cada mes, el 15". */
export function describirRepeticion(regla: Regla): string {
  const cada = regla.cada ?? 1;
  if (cada > 1) {
    switch (regla.freq) {
      case "HOURLY":
        return `Cada ${cada} horas`;
      case "DAILY":
        return `Cada ${cada} días`;
      case "MONTHLY":
        return `Cada ${cada} meses, el ${regla.diaDelMes}`;
      case "WEEKLY":
        return `Cada ${cada} semanas, ${regla.dias.length === 1 ? "el " : ""}${enumerar(regla.dias)}`;
    }
  }
  switch (regla.freq) {
    case "HOURLY":
      return "Cada hora";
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
      return `Cada ${enumerar(dias)}`;
    }
  }
}

// Captura en lenguaje natural: "mañana 10:00 llamar a Pepe !" → título, fecha e importancia.
// chrono-node (es) hace el grueso; aquí van las reglas propias para lo que no cubre bien.

import * as chrono from "chrono-node";
import { aIsoUtc } from "./fechas";
import { OPCIONES_POR_DEFECTO, type Opciones } from "./opciones";
import { aRrule, DIAS_ICAL, primeraOcurrencia, type DiaIcal, type Regla } from "./repeticion";

/** Trozo de lo escrito que la app ha entendido: [inicio, fin) sobre el texto original. */
export interface Tramo {
  inicio: number;
  fin: number;
  tipo: "fecha" | "repeticion" | "importante";
}

export interface Interpretacion {
  title: string;
  /** ISO 8601 UTC. Sin hora: medianoche local de ese día. null = sin fecha (tarea). */
  due_at: string | null;
  has_time: boolean;
  important: boolean;
  /** "!!": además de importante, el aviso se repite hasta que actúes. */
  insistent: boolean;
  /** Repetición en RRULE ("cada lunes" → "FREQ=WEEKLY;BYDAY=MO"); due_at es la primera ocurrencia. */
  rrule: string | null;
  /** Qué partes del texto se han entendido, en orden y sin solaparse (la captura las ilumina). */
  tramos: Tramo[];
}

// chrono en español con una regla añadida: "pasado mañana" (por sí solo solo ve "mañana").
const es = chrono.es.casual.clone();
es.parsers.push({
  pattern: () => /pasado\s+mañana/i,
  extract: (contexto) => {
    const d = new Date(contexto.refDate);
    d.setDate(d.getDate() + 2);
    return { day: d.getDate(), month: d.getMonth() + 1, year: d.getFullYear() };
  },
});

const DIAS = ["lunes", "martes", "miércoles", "miercoles", "jueves", "viernes", "sábado", "sabado", "domingo"];

/** Descarta lo que parece una fecha y no lo es: "llamar a Mar", "llamar a Domingo". */
function esFalsoPositivo(texto: string, indice: number): boolean {
  const palabra = texto.trim();
  if (/\d/.test(palabra) || /\s/.test(palabra)) return false;
  const minusculas = palabra.toLowerCase().replace(/\.$/, "");
  const esDia = DIAS.includes(minusculas);
  const esAbreviatura = !esDia && DIAS.some((d) => d.startsWith(minusculas));
  const esNombrePropio = esDia && indice > 0 && /^\p{Lu}/u.test(palabra);
  return esAbreviatura || esNombrePropio;
}

/** Palabras que se quedan sueltas delante de la fecha: "el lunes", "a las 8", "cada lunes". */
const CONECTOR_DELANTE = /(?:^|\s)(cada|el|la|a|para|desde|hasta)\s*$/i;

/** "mañana por la tarde": chrono no lo junta con la fecha. La tarde usa horaTarde; mañana y noche, solo el día. */
const FRANJA_DETRAS = /^\s+por la (mañana|tarde|noche)(?=\s|$|[,.;])/i;

/** "a las 9 y media", "a las 10 menos cuarto": chrono se queda en la hora en punto. */
const FRACCION_DETRAS = /^\s+(y media|y cuarto|menos cuarto)\b/i;
const MINUTOS_FRACCION: Record<string, number> = { "y media": 30, "y cuarto": 15, "menos cuarto": -15 };

// ───────── Repetición ─────────

/** Una regla a medias: a "cada semana" o "cada mes" les falta el día, que sale de la fecha o de hoy. */
type ReglaParcial = Regla | { freq: "WEEKLY"; dias: null } | { freq: "MONTHLY"; diaDelMes: null };

const DIA = "(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)";
const LISTA_DIAS = `${DIA}(?:(?:\\s*,\\s*|\\s+y\\s+)${DIA})*`;
const CADA = "(?:cada|todos\\s+los)";
/** Sin cifra ni letra pegada antes o después (\\b no sirve con tildes). */
const patronDe = (patron: string) => new RegExp(`(?<![\\p{L}\\d])(?:${patron})(?![\\p{L}\\d])`, "iu");

const DE_DIA: Record<string, DiaIcal> = { lu: "MO", ma: "TU", mi: "WE", ju: "TH", vi: "FR", sa: "SA", "sá": "SA", do: "SU" };
const diasDe = (lista: string): DiaIcal[] =>
  [...lista.toLowerCase().matchAll(new RegExp(DIA, "giu"))].map((m) => DE_DIA[m[0].slice(0, 2)]);

/** En orden: lo más concreto antes ("cada mes el 15" antes que "cada mes"; "fines de semana" antes que "semana"). */
const REPETICIONES: [RegExp, (m: RegExpMatchArray) => ReglaParcial][] = [
  [
    patronDe(`(?:de\\s+)?lunes\\s+a\\s+viernes|entre\\s+semana|${CADA}\\s+d[ií]as?\\s+laborables?|(?:los\\s+)?d[ií]as\\s+laborables`),
    () => ({ freq: "WEEKLY", dias: ["MO", "TU", "WE", "TH", "FR"] }),
  ],
  [patronDe(`${CADA}\\s+fin(?:es)?\\s+de\\s+semana|los\\s+fines\\s+de\\s+semana`), () => ({ freq: "WEEKLY", dias: ["SA", "SU"] })],
  [
    patronDe(`(?:el\\s+)?(?:d[ií]a\\s+)?(\\d{1,2})\\s+de\\s+cada\\s+mes`),
    (m) => ({ freq: "MONTHLY", diaDelMes: Number(m[1]) }),
  ],
  [
    patronDe(`${CADA}\\s+mes(?:es)?\\s*,?\\s*(?:el\\s+)?(?:d[ií]a\\s+)?(\\d{1,2})(?![:.,]\\d|\\s*h)`),
    (m) => ({ freq: "MONTHLY", diaDelMes: Number(m[1]) }),
  ],
  [patronDe(`${CADA}\\s+mes(?:es)?|mensualmente`), () => ({ freq: "MONTHLY", diaDelMes: null })],
  [patronDe(`${CADA}\\s+(${LISTA_DIAS})`), (m) => ({ freq: "WEEKLY", dias: diasDe(m[1]) })],
  [patronDe(`cada\\s+d[ií]a|todos\\s+los\\s+d[ií]as|a\\s+diario|diariamente`), () => ({ freq: "DAILY" })],
  [patronDe(`cada\\s+semana|todas\\s+las\\s+semanas|semanalmente`), () => ({ freq: "WEEKLY", dias: null })],
];

/** Cambia un trozo por espacios: así lo que queda conserva su posición en el texto original. */
const borrarTramo = (texto: string, inicio: number, fin: number) =>
  texto.slice(0, inicio) + " ".repeat(fin - inicio) + texto.slice(fin);

/** Busca la frase de repetición y la quita del texto. */
function extraerRepeticion(
  texto: string,
): { regla: ReglaParcial; resto: string; inicio: number; fin: number } | null {
  for (const [patron, regla] of REPETICIONES) {
    const m = texto.match(patron);
    if (m && m.index !== undefined) {
      const dias = regla(m);
      if (dias.freq === "MONTHLY" && dias.diaDelMes !== null && (dias.diaDelMes < 1 || dias.diaDelMes > 31)) continue;
      const fin = m.index + m[0].length;
      return { regla: dias, resto: borrarTramo(texto, m.index, fin), inicio: m.index, fin };
    }
  }
  return null;
}

/** Completa "cada semana"/"cada mes" con el día de la fecha dicha ("cada semana el viernes") o el de hoy. */
function completar(regla: ReglaParcial, dia: Date): Regla {
  if (regla.freq === "WEEKLY" && regla.dias === null) return { freq: "WEEKLY", dias: [DIAS_ICAL[dia.getDay()]] };
  if (regla.freq === "MONTHLY" && regla.diaDelMes === null) return { freq: "MONTHLY", diaDelMes: dia.getDate() };
  return regla as Regla;
}

/** "!" suelto marca importante; "!!" (o más), además, insistente.
 *  Sin /g para test(): con /g, test() guarda estado. */
const IMPORTANTE = /(?:^|\s)!+(?=\s|$)/;
const INSISTENTE = /(?:^|\s)!!+(?=\s|$)/;
const IMPORTANTES = new RegExp(IMPORTANTE.source, "g");

/** Ordena los tramos, les quita los espacios de los bordes y recorta lo que se pise con el anterior. */
function ordenarTramos(entrada: string, tramos: Tramo[]): Tramo[] {
  const limpios: Tramo[] = [];
  let desde = 0;
  for (const { inicio, fin, tipo } of [...tramos].sort((a, b) => a.inicio - b.inicio)) {
    let i = Math.max(inicio, desde);
    let f = fin;
    while (i < f && /\s/.test(entrada[i])) i++;
    while (f > i && /\s/.test(entrada[f - 1])) f--;
    if (i >= f) continue;
    limpios.push({ inicio: i, fin: f, tipo });
    desde = f;
  }
  return limpios;
}

function limpiarTitulo(texto: string): string {
  const limpio = texto
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:.-]+|[\s,;:-]+$/g, "")
    .trim();
  return limpio.charAt(0).toLocaleUpperCase("es") + limpio.slice(1);
}

export function interpretar(
  entrada: string,
  ahora: Date,
  opciones: Opciones = OPCIONES_POR_DEFECTO,
): Interpretacion {
  const important = IMPORTANTE.test(entrada);
  const insistent = INSISTENTE.test(entrada);
  const tramos: Tramo[] = [...entrada.matchAll(IMPORTANTES)].map((m) => ({
    inicio: m.index,
    fin: m.index + m[0].length,
    tipo: "importante",
  }));
  let texto = entrada.replace(IMPORTANTES, (m) => " ".repeat(m.length));
  const repeticion = extraerRepeticion(texto);
  if (repeticion) {
    texto = repeticion.resto;
    tramos.push({ inicio: repeticion.inicio, fin: repeticion.fin, tipo: "repeticion" });
  }

  const resultado = es
    .parse(texto, ahora, { forwardDate: true })
    .find((r) => !esFalsoPositivo(r.text, r.index));

  if (!resultado && repeticion) {
    const regla = completar(repeticion.regla, ahora);
    const titulo = limpiarTitulo(texto) || limpiarTitulo(entrada.replace(IMPORTANTES, " "));
    const primera = primeraOcurrencia(regla, ahora, null);
    return {
      title: titulo,
      due_at: aIsoUtc(primera),
      has_time: false,
      important,
      insistent,
      rrule: aRrule(regla),
      tramos: ordenarTramos(entrada, tramos),
    };
  }
  if (!resultado) {
    return {
      title: limpiarTitulo(texto) || entrada.trim(),
      due_at: null,
      has_time: false,
      important,
      insistent,
      rrule: null,
      tramos: ordenarTramos(entrada, tramos),
    };
  }

  let inicio = resultado.index;
  let fin = resultado.index + resultado.text.length;
  const fecha = resultado.start.date();
  let has_time = resultado.start.isCertain("hour");
  const franja = texto.slice(fin).match(FRANJA_DETRAS);
  if (franja) fin += franja[0].length;
  const frase = (resultado.text + (franja?.[0] ?? "")).toLowerCase();

  // Reglas propias sobre lo que entendió chrono.
  if (!has_time && /\btarde\b/.test(frase)) {
    fecha.setHours(opciones.horaTarde.h, opciones.horaTarde.m, 0, 0);
    has_time = true;
  } else if (!has_time && /^mañana(?: por la mañana)?$/.test(frase.trim())) {
    // "mañana" a secas (o "mañana por la mañana"): a la hora de "mañana" de las opciones.
    fecha.setHours(opciones.horaManana.h, opciones.horaManana.m, 0, 0);
    has_time = true;
  } else if (/mediod[ií]a/.test(frase)) {
    fecha.setHours(12, 0, 0, 0);
    has_time = true;
  }
  const fraccion = texto.slice(fin).match(FRACCION_DETRAS);
  if (has_time && fraccion) {
    fecha.setMinutes(fecha.getMinutes() + MINUTOS_FRACCION[fraccion[1].toLowerCase()]);
    fin += fraccion[0].length;
  }

  // Quita conectores sueltos delante ("cada", "el", "a"…), hasta dos: "para el lunes".
  for (let i = 0; i < 2; i++) {
    const conector = texto.slice(0, inicio).match(CONECTOR_DELANTE);
    if (!conector) break;
    inicio -= conector[0].length;
  }

  if (!has_time) fecha.setHours(0, 0, 0, 0);
  tramos.push({ inicio, fin, tipo: "fecha" });
  texto = texto.slice(0, inicio) + " " + texto.slice(fin);

  // Con repetición, de lo que entendió chrono solo valen la hora y, si lo dijo, el día
  // ("cada semana el viernes"); la fecha es la primera ocurrencia de la regla.
  let rrule: string | null = null;
  let due = fecha;
  if (repeticion) {
    const diaDicho = resultado.start.isCertain("weekday") || resultado.start.isCertain("day");
    const regla = completar(repeticion.regla, diaDicho ? fecha : ahora);
    due = primeraOcurrencia(regla, ahora, has_time ? { h: fecha.getHours(), m: fecha.getMinutes() } : null);
    rrule = aRrule(regla);
  }

  return {
    title: limpiarTitulo(texto) || limpiarTitulo(entrada.replace(IMPORTANTES, " ")),
    due_at: aIsoUtc(due),
    has_time,
    important,
    insistent,
    rrule,
    tramos: ordenarTramos(entrada, tramos),
  };
}

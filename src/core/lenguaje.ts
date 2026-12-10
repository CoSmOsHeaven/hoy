// Captura en lenguaje natural: "mañana 10:00 llamar a Pepe !" → título, fecha e importancia.
// chrono-node (es) hace el grueso; aquí van las reglas propias para lo que no cubre bien.

import * as chrono from "chrono-node";
import { aIsoUtc } from "./fechas";
import { OPCIONES_POR_DEFECTO, type Opciones } from "./opciones";

export interface Interpretacion {
  title: string;
  /** ISO 8601 UTC. Sin hora: medianoche local de ese día. null = Bandeja. */
  due_at: string | null;
  has_time: boolean;
  important: boolean;
  /** "!!": además de importante, el aviso se repite hasta que actúes. */
  insistent: boolean;
  /** Empezaba por "cada…". La RRULE llega en H5; por ahora solo se fija la primera fecha. */
  repite: boolean;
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

/** "!" suelto marca importante; "!!" (o más), además, insistente.
 *  Sin /g para test(): con /g, test() guarda estado. */
const IMPORTANTE = /(?:^|\s)!+(?=\s|$)/;
const INSISTENTE = /(?:^|\s)!!+(?=\s|$)/;
const IMPORTANTES = new RegExp(IMPORTANTE.source, "g");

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
  let texto = entrada.replace(IMPORTANTES, " ");

  const resultado = es
    .parse(texto, ahora, { forwardDate: true })
    .find((r) => !esFalsoPositivo(r.text, r.index));

  if (!resultado) {
    return { title: limpiarTitulo(texto) || entrada.trim(), due_at: null, has_time: false, important, insistent, repite: false };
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
  let repite = false;
  for (let i = 0; i < 2; i++) {
    const conector = texto.slice(0, inicio).match(CONECTOR_DELANTE);
    if (!conector) break;
    if (conector[1].toLowerCase() === "cada") repite = true;
    inicio -= conector[0].length;
  }

  if (!has_time) fecha.setHours(0, 0, 0, 0);
  texto = texto.slice(0, inicio) + " " + texto.slice(fin);

  return {
    title: limpiarTitulo(texto) || limpiarTitulo(entrada.replace(IMPORTANTES, " ")),
    due_at: aIsoUtc(fecha),
    has_time,
    important,
    insistent,
    repite,
  };
}

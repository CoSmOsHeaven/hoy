// Captura en lenguaje natural: "mañana 10:00 llamar a Pepe !" → título, fecha e importancia.
// chrono-node (es) hace el grueso; aquí van las reglas propias para lo que no cubre bien.

import * as chrono from "chrono-node";
import { aIsoUtc } from "./fechas";
import { OPCIONES_POR_DEFECTO, type Opciones } from "./opciones";
import { aRrule, DIAS_ICAL, INTERVALO_MAXIMO, primeraOcurrencia, type DiaIcal, type Regla } from "./repeticion";

/** Trozo de lo escrito que la app ha entendido: [inicio, fin) sobre el texto original. */
export interface Tramo {
  inicio: number;
  fin: number;
  tipo: "fecha" | "repeticion" | "preaviso" | "importante";
}

export interface Interpretacion {
  title: string;
  /** ISO 8601 UTC. Sin hora: medianoche local de ese día. null = sin fecha (tarea). */
  due_at: string | null;
  has_time: boolean;
  /** El día se ha dicho ("el viernes", "esta noche"); en "a las 18" a secas, no. */
  dia_dicho: boolean;
  /** La hora se ha dicho; en "mañana" a secas la pone la app y no cuenta. */
  hora_dicha: boolean;
  important: boolean;
  /** "!!": además de importante, el aviso se repite hasta que actúes. */
  insistent: boolean;
  /** Repetición en RRULE ("cada lunes" → "FREQ=WEEKLY;BYDAY=MO"); due_at es la primera ocurrencia. */
  rrule: string | null;
  /** "Avisa 30 min antes": 30. Sin hora no hay desde dónde contar y se queda en null. */
  remind_before_min: number | null;
  /** Se ha pedido un preaviso, pero no hay hora: la respuesta lo dice. */
  preaviso_sin_hora: boolean;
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

/** "mañana por la tarde", "a las 5 de la tarde": chrono no lo junta con la fecha. */
const FRANJA_DETRAS = /^\s+(?:por|de) la (mañana|tarde|noche|madrugada)(?=\s|$|[,.;])/i;

/** "el lunes que viene": forwardDate ya da el siguiente; solo hay que quitarlo del título. */
const QUE_VIENE_DETRAS = /^\s+que viene(?=\s|$|[,.;])/i;
const DIA_QUE_VIENE = /(?<=(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+)que viene(?=\s|$|[,.;])/giu;

/** Horas que, dichas a secas, son de la tarde: "a las 5 recoger al niño". A partir de las 7 vale lo escrito. */
const ULTIMA_HORA_AMBIGUA = 6;
/** Con el cero delante ("05:00") es la hora de 24 h, tal cual. */
const HORA_CON_CERO = /\blas?\s+0\d|(?<!\d)0\d[:.h]/;

/** Si una hora de 1 a 11 sin "am/pm" es en realidad de la tarde o de la noche. */
function esDeTarde(h: number, frase: string): boolean {
  if (h < 1 || h > 11) return false;
  if (/\btarde\b/.test(frase)) return true;
  if (/\bnoche\b/.test(frase)) return h >= 6; // "las 2 de la noche" es de madrugada
  if (/(?:por|de) la (?:mañana|madrugada)|\besta mañana/.test(frase) || HORA_CON_CERO.test(frase)) return false;
  return h <= ULTIMA_HORA_AMBIGUA;
}

/** "a las 9 y media", "a las 10 menos cuarto": chrono se queda en la hora en punto. */
const FRACCION_DETRAS = /^\s+(y media|y cuarto|menos cuarto)\b/i;
const MINUTOS_FRACCION: Record<string, number> = { "y media": 30, "y cuarto": 15, "menos cuarto": -15 };

// ───────── Repetición ─────────

/** Una regla a medias: a "cada semana" o "cada mes" les falta el día, que sale de la fecha o de hoy. */
type ReglaParcial =
  | Regla
  | { freq: "WEEKLY"; dias: null; cada?: number }
  | { freq: "MONTHLY"; diaDelMes: null; cada?: number };

const DIA = "(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)";
const LISTA_DIAS = `${DIA}(?:(?:\\s*,\\s*|\\s+y\\s+)${DIA})*`;
const CADA = "(?:cada|todos\\s+los)";
/** Sin cifra ni letra pegada antes o después (\\b no sirve con tildes). */
const patronDe = (patron: string) => new RegExp(`(?<![\\p{L}\\d])(?:${patron})(?![\\p{L}\\d])`, "iu");

const DE_DIA: Record<string, DiaIcal> = { lu: "MO", ma: "TU", mi: "WE", ju: "TH", vi: "FR", sa: "SA", "sá": "SA", do: "SU" };
const diasDe = (lista: string): DiaIcal[] =>
  [...lista.toLowerCase().matchAll(new RegExp(DIA, "giu"))].map((m) => DE_DIA[m[0].slice(0, 2)]);

const NUMEROS = ["un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
const N = `(\\d{1,3}|${NUMEROS.join("|")}|quince)`;
/** "2" o "dos" → { cada: 2 }. Con 1 no hay intervalo: "cada 1 día" es "cada día". */
function intervaloDe(texto: string): { cada?: number } {
  const t = texto.toLowerCase();
  const n = /^\d/.test(t) ? Number(t) : t === "quince" ? 15 : NUMEROS.indexOf(t) + 1;
  return n === 1 ? {} : { cada: n };
}

/** En orden: lo más concreto antes ("cada mes el 15" antes que "cada mes"; "fines de semana" antes que "semana"). */
const REPETICIONES: [RegExp, (m: RegExpMatchArray) => ReglaParcial][] = [
  [patronDe(`cada\\s+${N}\\s*(?:h|horas?)`), (m) => ({ freq: "HOURLY", ...intervaloDe(m[1]) })],
  [patronDe(`cada\\s+${N}\\s+d[ií]as?`), (m) => ({ freq: "DAILY", ...intervaloDe(m[1]) })],
  [
    patronDe(`cada\\s+${N}\\s+semanas?\\s*,?\\s*(?:el|los)\\s+(${LISTA_DIAS})`),
    (m) => ({ freq: "WEEKLY", dias: diasDe(m[2]), ...intervaloDe(m[1]) }),
  ],
  [patronDe(`cada\\s+${N}\\s+semanas?`), (m) => ({ freq: "WEEKLY", dias: null, ...intervaloDe(m[1]) })],
  [
    patronDe(`cada\\s+${N}\\s+mes(?:es)?\\s*,?\\s*el\\s+(?:d[ií]a\\s+)?(\\d{1,2})(?!\\s+de\\s)`),
    (m) => ({ freq: "MONTHLY", diaDelMes: Number(m[2]), ...intervaloDe(m[1]) }),
  ],
  [patronDe(`cada\\s+${N}\\s+mes(?:es)?`), (m) => ({ freq: "MONTHLY", diaDelMes: null, ...intervaloDe(m[1]) })],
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

// ───────── Preaviso ─────────

const MAS_NUMEROS: Record<string, number> = { una: 1, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50 };
const MINUTOS_DE: Record<string, number> = { m: 1, h: 60, d: 1440 };
const ANTELACION = `(?:(?<frase>media\\s+hora|hora\\s+y\\s+media|un\\s+cuarto\\s+de\\s+hora)|(?<n>\\d{1,3}|${[...NUMEROS, ...Object.keys(MAS_NUMEROS)].join("|")})\\s*(?<unidad>min(?:utos?)?|h|horas?|d[ií]as?))`;
const AVISA = "(?:av[ií]s(?:a|ar|e)(?:me)?(?:lo)?|recu[eé]rda(?:me)?(?:lo)?)";
/**
 * "avisa 30 min antes" (y "de", si sigue lo que hay que hacer: "avísame 10 min antes de la reunión").
 * Sin "avisa" también vale, pero no con "de" detrás: "la pastilla media hora antes de comer" es el título.
 */
const PREAVISO = [
  patronDe(`${AVISA}\\s+(?:con\\s+)?${ANTELACION}\\s+antes(?:\\s+(?:del|de(?:\\s+(?:la|el|los|las)(?!\\s+\\d))?)(?=\\s))?`),
  patronDe(`${ANTELACION}\\s+antes(?!\\s+del?(?![\\p{L}\\d]))`),
];

const ES_ANTELACION = patronDe(`${ANTELACION}\\s+antes`);
/** Un carácter que nadie escribe (uso privado de Unicode). */
const TAPA = "\uE000";

/** Busca el preaviso. `pedido`: lo dice con todas las letras ("avisa…"), no solo "10 min antes". */
function buscarPreaviso(texto: string): { minutos: number; pedido: boolean; inicio: number; fin: number } | null {
  for (const [i, patron] of PREAVISO.entries()) {
    const m = texto.match(patron);
    if (!m || m.index === undefined) continue;
    const { frase, n = "", unidad = "" } = m.groups!;
    let minutos: number;
    if (frase) minutos = /^media/i.test(frase) ? 30 : /^hora/i.test(frase) ? 90 : 15;
    else {
      const t = n.toLowerCase();
      minutos = (/^\d/.test(t) ? Number(t) : (MAS_NUMEROS[t] ?? NUMEROS.indexOf(t) + 1)) * MINUTOS_DE[unidad[0].toLowerCase()];
    }
    if (minutos > 0) return { minutos, pedido: i === 0, inicio: m.index, fin: m.index + m[0].length };
  }
  return null;
}

/** Los minutos del preaviso que se pide en un texto, haya hora o no. */
export const minutosDePreaviso = (texto: string): number | null => buscarPreaviso(texto)?.minutos ?? null;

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
      if (dias.cada !== undefined && (dias.cada < 1 || dias.cada > INTERVALO_MAXIMO[dias.freq])) continue;
      const fin = m.index + m[0].length;
      return { regla: dias, resto: borrarTramo(texto, m.index, fin), inicio: m.index, fin };
    }
  }
  return null;
}

/** Completa "cada semana"/"cada mes" con el día de la fecha dicha ("cada semana el viernes") o el de hoy. */
function completar(regla: ReglaParcial, dia: Date): Regla {
  if (regla.freq === "WEEKLY" && regla.dias === null) return { ...regla, dias: [DIAS_ICAL[dia.getDay()]] };
  if (regla.freq === "MONTHLY" && regla.diaDelMes === null) return { ...regla, diaDelMes: dia.getDate() };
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

const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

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
  const preaviso = buscarPreaviso(entrada);
  if (preaviso) {
    // Primero fuera el preaviso: si no, "10 min antes" se confunde con una fecha.
    const { minutos, pedido, inicio, fin } = preaviso;
    const resto = interpretarSinPreaviso(borrarTramo(entrada, inicio, fin), ahora, opciones);
    // "Llegar 10 min antes", sin fecha ni "avisa", es solo texto.
    if (pedido || resto.due_at) {
      return {
        ...resto,
        remind_before_min: resto.has_time ? minutos : null,
        preaviso_sin_hora: !resto.has_time,
        tramos: ordenarTramos(entrada, [...resto.tramos, { inicio, fin, tipo: "preaviso" }]),
      };
    }
  }
  // Lo que queda ("media hora antes de comer") es del título: se tapa para que chrono no vea
  // en "10 min" un "dentro de 10 minutos".
  const antelacion = entrada.match(ES_ANTELACION)?.[0] ?? "";
  const tapado = antelacion ? entrada.replace(antelacion, TAPA.repeat(antelacion.length)) : entrada;
  const resto = interpretarSinPreaviso(tapado, ahora, opciones);
  const title = antelacion ? limpiarTitulo(resto.title.replace(TAPA.repeat(antelacion.length), antelacion)) : resto.title;
  return { ...resto, title, remind_before_min: null, preaviso_sin_hora: false };
}

function interpretarSinPreaviso(
  entrada: string,
  ahora: Date,
  opciones: Opciones,
): Omit<Interpretacion, "remind_before_min" | "preaviso_sin_hora"> {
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

  // En blanco para que chrono junte "el viernes que viene a las 18:30" (se conservan las posiciones).
  texto = texto.replace(DIA_QUE_VIENE, (m) => " ".repeat(m.length));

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
      has_time: regla.freq === "HOURLY",
      dia_dicho: true,
      hora_dicha: regla.freq === "HOURLY",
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
      dia_dicho: false,
      hora_dicha: false,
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
  const fraccion = has_time ? texto.slice(fin).match(FRACCION_DETRAS) : null;
  if (fraccion) fin += fraccion[0].length;
  const franja = texto.slice(fin).match(FRANJA_DETRAS);
  if (franja) fin += franja[0].length;
  if (resultado.start.isCertain("weekday")) fin += entrada.slice(fin).match(QUE_VIENE_DETRAS)?.[0].length ?? 0;
  const frase = (resultado.text + (franja?.[0] ?? "")).toLowerCase();
  const dia_dicho =
    resultado.start.isCertain("weekday") || resultado.start.isCertain("day") || /\besta (?:mañana|tarde|noche)\b/.test(frase);

  // Reglas propias sobre lo que entendió chrono.
  let hora_dicha = true;
  if (has_time && !resultado.start.isCertain("meridiem")) {
    const h = fecha.getHours();
    if (h === 12 && /\bnoche\b/.test(frase)) fecha.setHours(24);
    else if (esDeTarde(h, frase)) {
      fecha.setHours(h + 12);
      // Sin día, chrono pudo saltar a mañana porque las 5:00 ya habían pasado: vuelve a hoy si aún toca.
      if (!dia_dicho) {
        fecha.setFullYear(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
        if (fecha <= ahora) fecha.setDate(fecha.getDate() + 1);
      }
    }
  } else if (!has_time) {
    const hora = /\btarde\b/.test(frase)
      ? opciones.horaTarde
      : /\bnoche\b/.test(frase)
        ? opciones.horaNoche
        : /^mañana(?: por la mañana)?$/.test(frase.trim())
          ? opciones.horaManana // "mañana" a secas (o "mañana por la mañana")
          : /mediod[ií]a/.test(frase)
            ? { h: 12, m: 0 }
            : null;
    has_time = hora !== null;
    hora_dicha = hora !== null && frase.trim() !== "mañana";
    // "Esta" es hoy, aunque chrono salte a mañana si ya es tarde.
    if (/\besta\b/.test(frase)) fecha.setFullYear(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    if (hora) fecha.setHours(hora.h, hora.m, 0, 0);
    // "Esta noche" a las 23:00: su hora ya pasó. Se queda en hoy, sin avisar al momento.
    if (hora && fecha <= ahora && fecha.toDateString() === ahora.toDateString()) has_time = hora_dicha = false;
  }
  if (fraccion) fecha.setMinutes(fecha.getMinutes() + MINUTOS_FRACCION[fraccion[1].toLowerCase()]);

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
    const regla = completar(repeticion.regla, dia_dicho ? fecha : ahora);
    if (regla.freq === "HOURLY") {
      // "Cada 8 horas" necesita una hora de salida: la dicha o, si solo hay día, la de "mañana".
      if (!has_time) fecha.setHours(opciones.horaManana.h, opciones.horaManana.m);
      if (fecha <= ahora) due = primeraOcurrencia(regla, ahora, null);
      has_time = hora_dicha = true;
    } else {
      // Con intervalo el día dicho es por el que se empieza a contar: "cada 3 días desde el lunes".
      const desde = dia_dicho && (regla.cada ?? 1) > 1 && fecha > ahora ? inicioDelDia(fecha) : ahora;
      due = primeraOcurrencia(regla, desde > ahora ? desde : ahora, has_time ? { h: fecha.getHours(), m: fecha.getMinutes() } : null);
    }
    rrule = aRrule(regla);
  }

  return {
    title: limpiarTitulo(texto) || limpiarTitulo(entrada.replace(IMPORTANTES, " ")),
    due_at: aIsoUtc(due),
    has_time,
    dia_dicho,
    hora_dicha,
    important,
    insistent,
    rrule,
    tramos: ordenarTramos(entrada, tramos),
  };
}

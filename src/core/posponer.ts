// Cambiar cuándo toca algo: +10 min, Mañana y mover a cualquier fecha escrita.
import { describirCuando, describirPreaviso, diasEntre } from "./formato";
import { aIsoUtc } from "./fechas";
import type { Item } from "./item";
import { interpretar, minutosDePreaviso } from "./lenguaje";
import type { Hora, Opciones } from "./opciones";
import { aRrule, deRrule, primeraOcurrencia } from "./repeticion";
import { responder } from "./respuesta";

/** Lo que cambia al mover un elemento. */
export type CambioDeFecha = Pick<Item, "due_at" | "has_time" | "snoozed_until" | "series_due_at" | "series_has_time"> &
  Partial<Pick<Item, "rrule" | "remind_before_min">>;

type ConFecha = Pick<Item, "due_at" | "has_time" | "rrule" | "series_due_at" | "series_has_time">;

/** Cuándo tocaba según su serie, aunque esta ocurrencia se haya movido. De aquí sale la siguiente. */
export function serieDe(item: ConFecha): { due_at: string | null; has_time: boolean } {
  return item.series_due_at
    ? { due_at: item.series_due_at, has_time: item.series_has_time ?? false }
    : { due_at: item.due_at, has_time: item.has_time };
}

/** Al mover algo que se repite solo se mueve esta vez: se apunta cuándo tocaba. */
function recordarSerie(item: ConFecha): Pick<Item, "series_due_at" | "series_has_time"> {
  if (!item.rrule || !item.due_at) return { series_due_at: null, series_has_time: null };
  const serie = serieDe(item);
  return { series_due_at: serie.due_at, series_has_time: serie.has_time };
}

/** +N min: el próximo aviso pasa a ahora + N. La fecha original (due_at) no cambia. */
export function posponer(ahora: Date, minutos: number): Pick<Item, "snoozed_until"> {
  return { snoozed_until: aIsoUtc(new Date(ahora.getTime() + minutos * 60_000)) };
}

/**
 * Mañana: pasa a mañana (respecto a hoy, no a su fecha) a la hora de "mañana" de las
 * opciones, tuviera hora o no. Se quita lo pospuesto. Ver docs/producto.md.
 */
export function aManana(item: ConFecha, ahora: Date, hora: Hora): CambioDeFecha {
  const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, hora.h, hora.m);
  return { due_at: aIsoUtc(manana), has_time: true, snoozed_until: null, ...recordarSerie(item) };
}

/** Hoy a otra hora ("Esta tarde" en el aviso). Se quita lo pospuesto. */
export function aEstaHora(item: ConFecha, ahora: Date, hora: Hora): CambioDeFecha {
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), hora.h, hora.m);
  return { due_at: aIsoUtc(hoy), has_time: true, snoozed_until: null, ...recordarSerie(item) };
}

/** Qué ofrece el aviso para dejarlo para luego hoy: la tarde, la noche si ya pasó, o nada. */
export function masTardeHoy(ahora: Date, { horaTarde, horaNoche }: Opciones): "tarde" | "noche" | null {
  const porLlegar = ({ h, m }: Hora) => h * 60 + m > ahora.getHours() * 60 + ahora.getMinutes();
  if (porLlegar(horaTarde)) return "tarde";
  return porLlegar(horaNoche) ? "noche" : null;
}

export interface Movimiento {
  campos: CambioDeFecha;
  /** Lo entendido, para enseñarlo antes de aceptar: "Viernes 11 dic, 17:30 · mañana". */
  respuesta: string[];
}

const QUITAR_PREAVISO = /^(?:sin|quitar(?: el)?) preaviso$/i;
const QUITAR_FECHA = /^(?:sin|quitar(?: la)?) fecha$/i;

/**
 * Mover con lenguaje natural (tecla R): "viernes", "a las 18", "en 2 horas", "cada martes", "sin fecha".
 * Lo que no se dice se mantiene: con solo el día, su hora; con solo la hora, su día si está por llegar;
 * y el preaviso, salvo que se diga otro ("avisa 10 min antes") o "sin preaviso".
 * null si no se entiende o si sobra texto: es mejor no mover que mover a donde no era.
 */
export function mover(item: ConFecha, entrada: string, ahora: Date, opciones: Opciones): Movimiento | null {
  const texto = entrada.trim();
  if (QUITAR_FECHA.test(texto)) {
    return {
      campos: { due_at: null, has_time: false, snoozed_until: null, series_due_at: null, series_has_time: null, rrule: null },
      respuesta: ["Sin fecha", item.rrule ? "deja de repetirse" : "te espera en Hoy"],
    };
  }

  const entendido = interpretar(texto, ahora, opciones);
  const soloPreaviso = entendido.tramos.length === 1 && entendido.tramos[0].tipo === "preaviso" && !sobra(texto, entendido.tramos);
  if (soloPreaviso || QUITAR_PREAVISO.test(texto)) return cambiarPreaviso(item, texto, ahora);
  if (!entendido.due_at || sobra(texto, entendido.tramos)) return null;

  let fecha = new Date(entendido.due_at);
  let has_time = entendido.has_time;
  const regla = entendido.rrule ? deRrule(entendido.rrule) : null;
  // Con una repetición nueva, la hora que se mantiene es la de la serie, no la de esta vez.
  const antes = regla ? serieDe(item) : item;
  const fechaDeAntes = antes.due_at ? new Date(antes.due_at) : null;

  if (!entendido.hora_dicha && fechaDeAntes && antes.has_time) {
    const hora = { h: fechaDeAntes.getHours(), m: fechaDeAntes.getMinutes() };
    if (regla) {
      fecha = primeraOcurrencia(regla, fecha > ahora ? fecha : ahora, hora);
      has_time = true;
    } else {
      const conSuHora = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), hora.h, hora.m);
      // "Hoy" cuando su hora ya pasó: se queda en hoy, sin hora.
      has_time = conSuHora > ahora;
      fecha = has_time ? conSuHora : new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
    }
  } else if (!regla && !entendido.dia_dicho && fechaDeAntes && diasEntre(ahora, fechaDeAntes) > 0) {
    fecha = new Date(
      fechaDeAntes.getFullYear(),
      fechaDeAntes.getMonth(),
      fechaDeAntes.getDate(),
      fecha.getHours(),
      fecha.getMinutes(),
    );
  }

  const due_at = aIsoUtc(fecha);
  // Puede tener hora aunque aquí no se diga: "el lunes, avisa 10 min antes" mantiene la suya.
  const pedido = minutosDePreaviso(texto);
  const remind_before_min = has_time ? pedido : null;
  const preaviso_sin_hora = pedido !== null && !has_time;
  const preaviso = remind_before_min === null ? {} : { remind_before_min };
  const respuesta = responder({ ...entendido, due_at, has_time, insistent: false, remind_before_min, preaviso_sin_hora }, ahora);
  if (regla) {
    return {
      campos: { due_at, has_time, snoozed_until: null, series_due_at: null, series_has_time: null, rrule: aRrule(regla), ...preaviso },
      respuesta,
    };
  }
  return {
    campos: { due_at, has_time, snoozed_until: null, ...recordarSerie(item), ...preaviso },
    respuesta: item.rrule ? [...respuesta, "solo esta vez"] : respuesta,
  };
}

/** Solo se ha dicho el preaviso: la fecha no se toca. Sin hora no hay desde dónde contar. */
function cambiarPreaviso(item: ConFecha, texto: string, ahora: Date): Movimiento | null {
  const { due_at, has_time, series_due_at, series_has_time } = item;
  if (!due_at || !has_time) return null;
  const remind_before_min = minutosDePreaviso(texto);
  return {
    campos: { due_at, has_time, series_due_at, series_has_time, snoozed_until: null, remind_before_min },
    respuesta: [
      describirCuando(due_at, has_time, ahora),
      remind_before_min === null ? "sin preaviso" : `avisa ${describirPreaviso(remind_before_min)}`,
    ],
  };
}

/** Queda algo sin entender en lo escrito, aparte de espacios y puntuación. */
function sobra(texto: string, tramos: { inicio: number; fin: number; tipo: string }[]): boolean {
  let resto = texto;
  for (const { inicio, fin, tipo } of [...tramos].reverse()) {
    if (tipo !== "importante") resto = resto.slice(0, inicio) + " " + resto.slice(fin);
  }
  return /[^\s,;.]/.test(resto);
}

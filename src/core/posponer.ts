// Acciones de un aviso que cambian cuándo toca: +10 min y Mañana.
import { aIsoUtc } from "./fechas";
import type { Item } from "./item";
import type { Hora } from "./opciones";

/** +N min: el próximo aviso pasa a ahora + N. La fecha original (due_at) no cambia. */
export function posponer(ahora: Date, minutos: number): Pick<Item, "snoozed_until"> {
  return { snoozed_until: aIsoUtc(new Date(ahora.getTime() + minutos * 60_000)) };
}

/**
 * Mañana: pasa a mañana (respecto a hoy, no a su fecha) a la hora de "mañana" de las
 * opciones, tuviera hora o no. Se quita lo pospuesto. Ver docs/producto.md.
 */
export function aManana(ahora: Date, hora: Hora): Pick<Item, "due_at" | "has_time" | "snoozed_until"> {
  const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, hora.h, hora.m);
  return { due_at: aIsoUtc(manana), has_time: true, snoozed_until: null };
}

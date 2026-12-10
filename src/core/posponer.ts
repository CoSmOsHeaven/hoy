// Acciones de un aviso que cambian cuándo toca: +10 min y Mañana.
import { aIsoUtc } from "./fechas";
import type { Item } from "./item";

/** +N min: el próximo aviso pasa a ahora + N. La fecha original (due_at) no cambia. */
export function posponer(ahora: Date, minutos: number): Pick<Item, "snoozed_until"> {
  return { snoozed_until: aIsoUtc(new Date(ahora.getTime() + minutos * 60_000)) };
}

/**
 * Mañana: pasa a mañana (respecto a hoy, no a su fecha) a la misma hora local.
 * Lo que no tiene hora sigue sin hora (medianoche local de mañana). Se quita lo pospuesto.
 * Decisión provisional de docs/producto.md ("¿Mañana usa la misma hora o la hora por defecto?").
 */
export function aManana(
  item: Pick<Item, "due_at" | "has_time">,
  ahora: Date,
): Pick<Item, "due_at" | "snoozed_until"> {
  const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
  if (item.has_time && item.due_at) {
    const original = new Date(item.due_at);
    manana.setHours(original.getHours(), original.getMinutes(), 0, 0);
  }
  return { due_at: aIsoUtc(manana), snoozed_until: null };
}

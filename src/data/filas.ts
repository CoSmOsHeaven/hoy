import type { Item } from "../core/item";

/** Fila de SQLite → Item. SQLite no tiene booleanos de verdad: pueden llegar como 0/1. */
export function filaAItem(fila: Record<string, unknown>): Item {
  const texto = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    id: String(fila.id),
    title: String(fila.title),
    notes: texto(fila.notes),
    due_at: texto(fila.due_at),
    has_time: Boolean(fila.has_time),
    tz: String(fila.tz),
    important: Boolean(fila.important),
    insistent: Boolean(fila.insistent),
    rrule: texto(fila.rrule),
    snoozed_until: texto(fila.snoozed_until),
    completed_at: texto(fila.completed_at),
    created_at: String(fila.created_at),
    updated_at: String(fila.updated_at),
    deleted_at: texto(fila.deleted_at),
  };
}

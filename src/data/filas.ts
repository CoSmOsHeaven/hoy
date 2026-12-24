import type { Item } from "../core/item";

// SQLite no tiene booleanos de verdad: se guardan como 0/1. Ojo: el plugin SQL de
// Tauri guarda un booleano de JS como el texto 'true'/'false', así que hay que
// convertirlos antes de escribir (valorASql) y leer con tolerancia (booleano).

/** Valor de JS → valor para el plugin SQL. */
export function valorASql(valor: unknown): unknown {
  return typeof valor === "boolean" ? (valor ? 1 : 0) : valor;
}

function booleano(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true";
}

/** Fila de SQLite → Item. */
export function filaAItem(fila: Record<string, unknown>): Item {
  const texto = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    id: String(fila.id),
    title: String(fila.title),
    notes: texto(fila.notes),
    due_at: texto(fila.due_at),
    has_time: booleano(fila.has_time),
    tz: String(fila.tz),
    important: booleano(fila.important),
    insistent: booleano(fila.insistent),
    rrule: texto(fila.rrule),
    series_due_at: texto(fila.series_due_at),
    series_has_time: texto(fila.series_has_time) === null ? null : booleano(fila.series_has_time),
    previous_id: texto(fila.previous_id),
    snoozed_until: texto(fila.snoozed_until),
    remind_before_min: texto(fila.remind_before_min) === null ? null : Number(fila.remind_before_min),
    completed_at: texto(fila.completed_at),
    created_at: String(fila.created_at),
    updated_at: String(fila.updated_at),
    deleted_at: texto(fila.deleted_at),
  };
}

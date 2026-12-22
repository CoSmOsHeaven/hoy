import type { Item } from "./item";

// "Hoy" es el día local del dispositivo. Un elemento sin hora guarda en due_at
// la medianoche local de su día (en UTC), así que cae dentro del día que toca.

function inicioDelDia(fecha: Date): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

function inicioDelDiaSiguiente(fecha: Date): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + 1);
}

function vivo(item: Item): boolean {
  return item.deleted_at === null;
}

function pendiente(item: Item): boolean {
  return vivo(item) && item.completed_at === null;
}

const porFecha = (a: Item, b: Item) =>
  (a.due_at ?? "").localeCompare(b.due_at ?? "") || a.created_at.localeCompare(b.created_at);

/** Atrasado = vence antes de hoy y no está completado. Se calcula, no se guarda. */
export function esAtrasado(item: Item, ahora: Date): boolean {
  return pendiente(item) && item.due_at !== null && new Date(item.due_at) < inicioDelDia(ahora);
}

/**
 * Vista Hoy: atrasadas → con hora (cronológico) → sin hora → sin fecha.
 * Lo sin fecha (tareas) vive aquí, al final, lo más reciente arriba: no avisa ni se atrasa.
 */
export function itemsDeHoy(items: Item[], ahora: Date): Item[] {
  const finDeHoy = inicioDelDiaSiguiente(ahora);
  const deHoy = items.filter(
    (i) => pendiente(i) && i.due_at !== null && new Date(i.due_at) < finDeHoy,
  );
  const atrasadas = deHoy.filter((i) => esAtrasado(i, ahora)).sort(porFecha);
  const resto = deHoy.filter((i) => !esAtrasado(i, ahora));
  const conHora = resto.filter((i) => i.has_time).sort(porFecha);
  const sinHora = resto.filter((i) => !i.has_time).sort(porFecha);
  const sinFecha = items
    .filter((i) => pendiente(i) && i.due_at === null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return [...atrasadas, ...conHora, ...sinHora, ...sinFecha];
}

/** Vista Próximos: pendientes con fecha de mañana en adelante, en orden cronológico. */
export function itemsProximos(items: Item[], ahora: Date): Item[] {
  const finDeHoy = inicioDelDiaSiguiente(ahora);
  return items
    .filter((i) => pendiente(i) && i.due_at !== null && new Date(i.due_at) >= finDeHoy)
    .sort(porFecha);
}

/** Días que enseña la pestaña Hechas. Lo anterior sigue en la base de datos. */
export const DIAS_DE_HISTORIAL = 30;

/** Desde cuándo se enseña lo hecho: medianoche local de hace DIAS_DE_HISTORIAL - 1 días (hoy cuenta). */
export function inicioDelHistorial(ahora: Date): Date {
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - (DIAS_DE_HISTORIAL - 1));
}

/** Vista Hechas: completadas (no borradas) del historial, lo más reciente arriba. */
export function itemsHechos(items: Item[], ahora: Date): Item[] {
  const desde = inicioDelHistorial(ahora);
  return items
    .filter((i) => vivo(i) && i.completed_at !== null && new Date(i.completed_at) >= desde)
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!));
}

/** Día local como AAAA-MM-DD. */
export function claveDelDia(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Día local (AAAA-MM-DD) en que se completó: sirve para agrupar la vista Hechas. */
export function diaDeCompletado(item: Item): string {
  return claveDelDia(new Date(item.completed_at!));
}

/** Ya pasó su hora hoy (con hora, de hoy, sin completar): en Hoy se ve más apagado. */
export function yaPaso(item: Item, ahora: Date): boolean {
  return (
    pendiente(item) &&
    item.has_time &&
    item.due_at !== null &&
    !esAtrasado(item, ahora) &&
    new Date(item.due_at) <= ahora
  );
}

/**
 * Dónde va el marcador "ahora" en la lista de Hoy: el índice de la fila delante de la que
 * se pinta. Va antes de lo primero con hora que aún no ha llegado o, si ya pasó todo, justo
 * después de lo último con hora. Sin nada con hora hoy no hay marcador (null).
 */
export function indiceDeAhora(lista: Item[], ahora: Date): number | null {
  let ultimo = -1;
  for (let i = 0; i < lista.length; i++) {
    const item = lista[i];
    if (!item.has_time || item.due_at === null || esAtrasado(item, ahora)) continue;
    if (new Date(item.due_at) > ahora) return i;
    ultimo = i;
  }
  return ultimo >= 0 ? ultimo + 1 : null;
}

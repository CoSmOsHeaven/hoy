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

/** Vista Hoy: atrasadas → con hora (cronológico) → sin hora. */
export function itemsDeHoy(items: Item[], ahora: Date): Item[] {
  const finDeHoy = inicioDelDiaSiguiente(ahora);
  const deHoy = items.filter(
    (i) => pendiente(i) && i.due_at !== null && new Date(i.due_at) < finDeHoy,
  );
  const atrasadas = deHoy.filter((i) => esAtrasado(i, ahora)).sort(porFecha);
  const resto = deHoy.filter((i) => !esAtrasado(i, ahora));
  const conHora = resto.filter((i) => i.has_time).sort(porFecha);
  const sinHora = resto.filter((i) => !i.has_time).sort(porFecha);
  return [...atrasadas, ...conHora, ...sinHora];
}

/** Vista Bandeja: pendientes sin fecha, lo más reciente arriba. */
export function itemsDeBandeja(items: Item[]): Item[] {
  return items
    .filter((i) => pendiente(i) && i.due_at === null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Vista Próximos: pendientes con fecha de mañana en adelante, en orden cronológico. */
export function itemsProximos(items: Item[], ahora: Date): Item[] {
  const finDeHoy = inicioDelDiaSiguiente(ahora);
  return items
    .filter((i) => pendiente(i) && i.due_at !== null && new Date(i.due_at) >= finDeHoy)
    .sort(porFecha);
}

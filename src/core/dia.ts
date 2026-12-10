// El día como espacio: la línea del día del panel y el tinte del cristal según la hora.

/** Tramo del día que pinta la línea: de 7:00 a 23:00, ampliado si algo cae fuera. */
export interface Rango {
  inicio: Date;
  fin: Date;
}

const HORA_INICIO = 7;
const HORA_FIN = 23;

/** Rango del día de `ahora` que cubre de 7 a 23 h y, si hace falta, `ahora` y las `fechas`. */
export function rangoDelDia(ahora: Date, fechas: Date[]): Rango {
  const dia = (h: number) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), h);
  let inicio = dia(HORA_INICIO);
  let fin = dia(HORA_FIN);
  for (const f of [ahora, ...fechas]) {
    if (f < inicio) inicio = dia(f.getHours());
    if (f > fin) fin = dia(Math.min(f.getHours() + 1, 24));
  }
  return { inicio, fin };
}

/** Posición de `fecha` en el rango, de 0 a 1. */
export function posicion(fecha: Date, { inicio, fin }: Rango): number {
  const p = (fecha.getTime() - inicio.getTime()) / (fin.getTime() - inicio.getTime());
  return Math.min(1, Math.max(0, p));
}

type Rgba = [number, number, number, number];

/**
 * Tinte del cristal a lo largo del día (minuto del día → color).
 * Casi imperceptible a propósito: azulado de noche, cálido al amanecer y al atardecer,
 * neutro en las horas centrales.
 */
const TINTES: [number, Rgba][] = [
  [0, [70, 110, 220, 0.07]],
  [6 * 60, [70, 110, 220, 0.06]],
  [8 * 60, [255, 160, 80, 0.07]],
  [11 * 60, [255, 255, 255, 0]],
  [16 * 60, [255, 255, 255, 0]],
  [19 * 60, [255, 140, 70, 0.07]],
  [21 * 60 + 30, [110, 100, 220, 0.06]],
  [24 * 60, [70, 110, 220, 0.07]],
];

/** Tinte para una hora local, interpolado entre los puntos de TINTES. */
export function tinteDeLaHora(fecha: Date): string {
  const minuto = fecha.getHours() * 60 + fecha.getMinutes();
  const i = TINTES.findIndex(([m]) => m > minuto);
  const [m0, c0] = TINTES[i - 1];
  const [m1, c1] = TINTES[i];
  const t = (minuto - m0) / (m1 - m0);
  const [r, g, b, a] = c0.map((v, k) => v + (c1[k] - v) * t);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

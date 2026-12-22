// El halo del día: un anillo de 24 horas con un trazo por cada cosa hecha, a la hora en que se hizo.

import type { Item } from "./item";
import { claveDelDia, DIAS_DE_HISTORIAL, diaDeCompletado, inicioDelHistorial } from "./vistas";

export interface Trazo {
  id: string;
  /** Dónde cae su centro en el anillo, de 0 a 1 desde arriba y en el sentido del reloj. Mediodía arriba. */
  giro: number;
  /** 0 = pegado al anillo; si coincide con otro trazo, sube a la siguiente capa. */
  capa: number;
  color: string;
  importante: boolean;
}

export interface HaloDelDia {
  /** Día local (AAAA-MM-DD), como diaDeCompletado. */
  dia: string;
  fecha: Date;
  trazos: Trazo[];
}

/** Lo que ocupa cada trazo, en vueltas (una hora). */
export const LARGO_TRAZO = 1 / 24;
/** Aire mínimo entre dos trazos de la misma capa. */
const HUECO = 1 / 120;
export const CAPAS = 4;

/** Color por la luz de esa hora: azul de noche, naranja al alba, dorado de día y rosa al anochecer. */
const COLORES: [number, [number, number, number]][] = [
  [0, [104, 122, 226]],
  [6, [138, 118, 224]],
  [8.5, [255, 128, 74]],
  [13, [250, 180, 40]],
  [17, [255, 138, 52]],
  [20, [232, 88, 128]],
  [22, [140, 100, 220]],
  [24, [104, 122, 226]],
];

function colorDeLaHora(hora: number): string {
  const i = COLORES.findIndex(([h]) => h > hora);
  const [h0, c0] = COLORES[i - 1];
  const [h1, c1] = COLORES[i];
  const t = (hora - h0) / (h1 - h0);
  return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(", ")})`;
}

const separacion = (a: number, b: number) => {
  const d = Math.abs(a - b);
  return Math.min(d, 1 - d);
};

export function trazosDe(items: Item[]): Trazo[] {
  const trazos: Trazo[] = [];
  const hechos = items
    .filter((i) => i.completed_at !== null)
    .sort((a, b) => a.completed_at!.localeCompare(b.completed_at!));
  for (const item of hechos) {
    const d = new Date(item.completed_at!);
    const hora = d.getHours() + d.getMinutes() / 60;
    const giro = (hora / 24 + 0.5) % 1;
    const libre = (capa: number) =>
      trazos.every((t) => t.capa !== capa || separacion(t.giro, giro) >= LARGO_TRAZO + HUECO);
    let capa = 0;
    // Con todo lleno se queda en la última: los trazos se superponen, pero el anillo no crece más.
    while (capa < CAPAS - 1 && !libre(capa)) capa++;
    trazos.push({ id: item.id, giro, capa, color: colorDeLaHora(hora), importante: item.important });
  }
  return trazos;
}

/** Los halos del historial, del día más antiguo a hoy. Los días sin nada hecho salen sin trazos. */
export function halosDelHistorial(hechos: Item[], ahora: Date): HaloDelDia[] {
  const porDia = new Map<string, Item[]>();
  for (const item of hechos) {
    if (item.completed_at === null) continue;
    const dia = diaDeCompletado(item);
    porDia.set(dia, [...(porDia.get(dia) ?? []), item]);
  }
  const desde = inicioDelHistorial(ahora);
  return Array.from({ length: DIAS_DE_HISTORIAL }, (_, n) => {
    const fecha = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + n);
    const dia = claveDelDia(fecha);
    return { dia, fecha, trazos: trazosDe(porDia.get(dia) ?? []) };
  });
}

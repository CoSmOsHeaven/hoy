// El cielo de la cabecera del panel: colores, sol, luna y estrellas según la fecha y la hora.
// Todo se calcula aquí, sin red ni permiso de ubicación.

type Rgb = [number, number, number];

export interface Cielo {
  /** Degradado, de arriba abajo. */
  arriba: string;
  abajo: string;
  /** El cielo es oscuro: el texto de encima va en claro. No depende del tema de la app. */
  oscuro: boolean;
  /** Cuánto se ven las estrellas, de 0 a 1. */
  estrellas: number;
  /** El sol de día o la luna de noche: `x` recorre su arco de 0 a 1 y `altura` va de 0 (horizonte) a 1. */
  astro: { tipo: "sol" | "luna"; x: number; altura: number };
  /** Fase de la luna: 0 nueva, 0.25 cuarto creciente, 0.5 llena, 0.75 cuarto menguante. */
  fase: number;
}

const MINUTOS_DEL_DIA = 24 * 60;
const minutoDe = (f: Date) => f.getHours() * 60 + f.getMinutes();

/** Latitud para la duración del día: la del centro de la península. */
const LATITUD = (40 * Math.PI) / 180;
/** Mediodía solar en hora de invierno (13:15 en Madrid). */
const MEDIODIA_SOLAR = 13 * 60 + 15;

/** Amanecer y ocaso aproximados (minuto local del día). Cambian con la estación y el horario de verano. */
export function horasDeSol(fecha: Date): { amanecer: number; ocaso: number } {
  const dia = Math.floor((fecha.getTime() - new Date(fecha.getFullYear(), 0, 1).getTime()) / 86_400_000);
  const declinacion = -0.4093 * Math.cos((2 * Math.PI * (dia + 10)) / 365);
  const mitad = (Math.acos(-Math.tan(LATITUD) * Math.tan(declinacion)) / Math.PI) * 12 * 60;
  // getTimezoneOffset baja con el horario de verano: la diferencia son los minutos adelantados.
  const invierno = new Date(fecha.getFullYear(), 0, 1).getTimezoneOffset();
  const mediodia = MEDIODIA_SOLAR + invierno - fecha.getTimezoneOffset();
  return { amanecer: mediodia - mitad, ocaso: mediodia + mitad };
}

const MES_LUNAR = 29.530588853;
const LUNA_NUEVA = Date.UTC(2000, 0, 6, 18, 14);

/** Fase de la luna de 0 a 1 (0 = nueva, 0.5 = llena), por el mes lunar medio: acierta con ± medio día. */
export function faseLunar(fecha: Date): number {
  const meses = (fecha.getTime() - LUNA_NUEVA) / 86_400_000 / MES_LUNAR;
  return meses - Math.floor(meses);
}

/** Parte iluminada de la luna como `path` de SVG, centrada en 0,0. Creciente: luz a la derecha. */
export function trazoDeLuna(fase: number, r: number): string {
  const creciente = fase < 0.5;
  const f = creciente ? fase : 1 - fase;
  const rx = (r * Math.abs(Math.cos(2 * Math.PI * f))).toFixed(2);
  const lado = creciente ? 1 : 0;
  // El borde de la sombra: con menos de media luna se curva hacia la luz; con más, hacia el otro lado.
  const sombra = f < 0.25 ? 1 - lado : lado;
  return `M0 ${-r}A${r} ${r} 0 0 ${lado} 0 ${r}A${rx} ${r} 0 0 ${sombra} 0 ${-r}Z`;
}

const NOCHE: [Rgb, Rgb] = [[13, 19, 46], [34, 44, 88]];
const DIA: [Rgb, Rgb] = [[126, 186, 236], [196, 226, 246]];

/** Colores clave a lo largo del día, según el amanecer y el ocaso. */
function colores(fecha: Date): [number, [Rgb, Rgb]][] {
  const { amanecer, ocaso } = horasDeSol(fecha);
  return [
    [0, NOCHE],
    [amanecer - 80, NOCHE],
    [amanecer - 20, [[44, 44, 96], [128, 72, 112]]],
    [amanecer + 20, [[176, 172, 214], [255, 190, 150]]],
    [amanecer + 110, DIA],
    [ocaso - 110, DIA],
    [ocaso - 20, [[222, 174, 170], [255, 184, 112]]],
    [ocaso + 20, [[62, 48, 108], [148, 66, 92]]],
    [ocaso + 80, NOCHE],
    [MINUTOS_DEL_DIA, NOCHE],
  ];
}

const mezclar = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;

/** Luminancia relativa (WCAG), para elegir el color del texto. */
export function luminancia(color: Rgb): number {
  const [r, g, b] = color.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Por debajo de esta luminancia contrasta más el texto claro que el oscuro. */
const LUMINANCIA_LIMITE = 0.2;

/** Los dos colores del degradado a una hora. */
export function degradado(fecha: Date): [Rgb, Rgb] {
  const minuto = minutoDe(fecha);
  const puntos = colores(fecha);
  const i = Math.max(1, puntos.findIndex(([m]) => m > minuto));
  const [m0, [arriba0, abajo0]] = puntos[i - 1];
  const [m1, [arriba1, abajo1]] = puntos[i];
  const t = (minuto - m0) / (m1 - m0);
  return [mezclar(arriba0, arriba1, t), mezclar(abajo0, abajo1, t)];
}

export function cieloDe(fecha: Date): Cielo {
  const [arriba, abajo] = degradado(fecha);
  const { amanecer, ocaso } = horasDeSol(fecha);
  const minuto = minutoDe(fecha);
  const deDia = minuto >= amanecer && minuto < ocaso;
  const x = deDia
    ? (minuto - amanecer) / (ocaso - amanecer)
    : ((minuto - ocaso + MINUTOS_DEL_DIA) % MINUTOS_DEL_DIA) / (MINUTOS_DEL_DIA - ocaso + amanecer);
  const luz = (luminancia(arriba) + luminancia(abajo)) / 2;
  return {
    arriba: `rgb(${arriba.join(", ")})`,
    abajo: `rgb(${abajo.join(", ")})`,
    oscuro: luz < LUMINANCIA_LIMITE,
    estrellas: Math.min(1, Math.max(0, 1 - (luz - 0.02) / 0.08)),
    astro: { tipo: deDia ? "sol" : "luna", x, altura: Math.sin(Math.PI * x) },
    fase: faseLunar(fecha),
  };
}

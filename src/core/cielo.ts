// El cielo de la cabecera del panel: colores, sol, luna y estrellas según la fecha y la hora.
// Todo se calcula aquí, sin red ni permiso de ubicación.

type Rgb = [number, number, number];

/** Degradado del cielo, de arriba abajo. */
export type Degradado = [Rgb, Rgb];

export interface Cielo {
  /** Un cielo por tema: pastel en claro y profundo en oscuro. El texto de encima es el del tema. */
  claro: Degradado;
  oscuro: Degradado;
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

/** Momentos del día con color propio, en los dos temas. */
const PALETA = {
  noche: { claro: [[178, 188, 234], [216, 218, 244]], oscuro: [[16, 22, 56], [34, 40, 84]] },
  alba: { claro: [[196, 192, 234], [251, 212, 208]], oscuro: [[44, 42, 98], [112, 66, 104]] },
  amanecer: { claro: [[188, 210, 244], [255, 220, 190]], oscuro: [[52, 70, 124], [138, 88, 84]] },
  dia: { claro: [[150, 204, 246], [214, 236, 252]], oscuro: [[30, 84, 140], [44, 100, 146]] },
  atardecer: { claro: [[196, 206, 242], [255, 212, 168]], oscuro: [[62, 64, 118], [146, 86, 58]] },
  anochecer: { claro: [[190, 180, 230], [249, 200, 200]], oscuro: [[48, 38, 98], [124, 56, 88]] },
} satisfies Record<string, { claro: Degradado; oscuro: Degradado }>;

const mezclar = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as Rgb;

/** Minutos de luz que quedan antes de amanecer y después del ocaso. */
const CREPUSCULO = 80;

export function cieloDe(fecha: Date): Cielo {
  const { amanecer, ocaso } = horasDeSol(fecha);
  const minuto = minutoDe(fecha);

  const momentos: [number, keyof typeof PALETA][] = [
    [0, "noche"],
    [amanecer - CREPUSCULO, "noche"],
    [amanecer - 20, "alba"],
    [amanecer + 20, "amanecer"],
    [amanecer + 110, "dia"],
    [ocaso - 110, "dia"],
    [ocaso - 20, "atardecer"],
    [ocaso + 20, "anochecer"],
    [ocaso + CREPUSCULO, "noche"],
    [MINUTOS_DEL_DIA, "noche"],
  ];
  const i = momentos.findIndex(([m]) => m > minuto);
  const [m0, antes] = momentos[i - 1];
  const [m1, despues] = momentos[i];
  const t = (minuto - m0) / (m1 - m0);
  const colores = (tema: "claro" | "oscuro"): Degradado => {
    const [a, b]: Degradado[] = [PALETA[antes][tema], PALETA[despues][tema]];
    return [mezclar(a[0], b[0], t), mezclar(a[1], b[1], t)];
  };

  const deDia = minuto >= amanecer && minuto < ocaso;
  const x = deDia
    ? (minuto - amanecer) / (ocaso - amanecer)
    : ((minuto - ocaso + MINUTOS_DEL_DIA) % MINUTOS_DEL_DIA) / (MINUTOS_DEL_DIA - ocaso + amanecer);
  const sinSol = deDia ? 0 : minuto < amanecer ? amanecer - minuto : minuto - ocaso;
  return {
    claro: colores("claro"),
    oscuro: colores("oscuro"),
    estrellas: Math.min(1, sinSol / CREPUSCULO),
    astro: { tipo: deDia ? "sol" : "luna", x, altura: Math.sin(Math.PI * x) },
    fase: faseLunar(fecha),
  };
}

/** Hora del día, en la zona local del dispositivo. */
export interface Hora {
  h: number;
  m: number;
}

/** Tema de las ventanas: el del sistema, o claro u oscuro siempre. */
export type Tema = "sistema" | "claro" | "oscuro";
const TEMAS: Tema[] = ["sistema", "claro", "oscuro"];

/** Quién enseña los avisos: la tarjeta de Halo o las notificaciones de macOS. */
export type Avisos = "halo" | "macos";
const AVISOS: Avisos[] = ["halo", "macos"];

/** Opciones de la app. Se guardan en la tabla settings como pares clave-valor de texto. */
export interface Opciones {
  /** Hora a la que avisa algo con fecha pero sin hora. */
  horaSinHora: Hora;
  /** Hora que se pone al decir "mañana" sin hora, al capturar o con la tecla M. */
  horaManana: Hora;
  /** Hora que se entiende por "esta tarde". */
  horaTarde: Hora;
  /** Hora que se entiende por "esta noche". */
  horaNoche: Hora;
  /** Cada cuántos minutos vuelve a avisar un elemento insistente. */
  insistenciaMin: number;
  avisos: Avisos;
  /** "Dentista · 12 min" junto al icono de la barra, en los últimos 15 minutos. */
  cuentaAtras: boolean;
  tema: Tema;
  /** Atajo global de captura, en el formato del plugin: "Alt+Space", "Cmd+Shift+KeyN"… */
  atajo: string;
}

export const OPCIONES_POR_DEFECTO: Opciones = {
  horaSinHora: { h: 9, m: 0 },
  horaManana: { h: 9, m: 0 },
  horaTarde: { h: 16, m: 0 },
  horaNoche: { h: 21, m: 0 },
  insistenciaMin: 5,
  avisos: "halo",
  cuentaAtras: true,
  tema: "sistema",
  atajo: "Alt+Space",
};

/** Claves en la tabla settings. Rust lee las mismas (src-tauri/src/programador.rs, lib.rs). */
export const CLAVES = {
  horaSinHora: "hora_sin_hora",
  horaManana: "hora_manana",
  horaTarde: "hora_tarde",
  horaNoche: "hora_noche",
  insistenciaMin: "insistencia_min",
  avisos: "avisos",
  cuentaAtras: "cuenta_atras",
  tema: "tema",
  atajo: "atajo",
} as const satisfies Record<keyof Opciones, string>;

const INTERVALOS = [1, 2, 5, 10, 15, 30, 60];

/** Los minutos entre los que se elige la insistencia. Si el actual es otro, también está. */
export function intervalosDeInsistencia(actual: number): number[] {
  return [...new Set([...INTERVALOS, actual])].sort((a, b) => a - b);
}

/** 1 → "cada minuto", 5 → "cada 5 min", 60 → "cada hora". */
export function describirIntervalo(min: number): string {
  if (min === 1) return "cada minuto";
  return min === 60 ? "cada hora" : `cada ${min} min`;
}

/** "09:00" → { h: 9, m: 0 }. null si no es una hora válida. */
export function leerHora(texto: string): Hora | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? { h, m: min } : null;
}

export function escribirHora({ h, m }: Hora): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Filas de settings → Opciones. Lo que falte o no sea válido se queda con su valor por defecto. */
export function opcionesDesdeAjustes(ajustes: Record<string, string>): Opciones {
  const d = OPCIONES_POR_DEFECTO;
  const insistencia = Number(ajustes[CLAVES.insistenciaMin]);
  return {
    horaSinHora: leerHora(ajustes[CLAVES.horaSinHora] ?? "") ?? d.horaSinHora,
    horaManana: leerHora(ajustes[CLAVES.horaManana] ?? "") ?? d.horaManana,
    horaTarde: leerHora(ajustes[CLAVES.horaTarde] ?? "") ?? d.horaTarde,
    horaNoche: leerHora(ajustes[CLAVES.horaNoche] ?? "") ?? d.horaNoche,
    insistenciaMin: Number.isInteger(insistencia) && insistencia >= 1 ? insistencia : d.insistenciaMin,
    avisos: AVISOS.find((a) => a === ajustes[CLAVES.avisos]) ?? d.avisos,
    cuentaAtras: { "0": false, "1": true }[ajustes[CLAVES.cuentaAtras]] ?? d.cuentaAtras,
    tema: TEMAS.find((t) => t === ajustes[CLAVES.tema]) ?? d.tema,
    atajo: ajustes[CLAVES.atajo]?.trim() || d.atajo,
  };
}

/** Opciones → filas de settings. */
export function ajustesDesdeOpciones(o: Opciones): Record<string, string> {
  return {
    [CLAVES.horaSinHora]: escribirHora(o.horaSinHora),
    [CLAVES.horaManana]: escribirHora(o.horaManana),
    [CLAVES.horaTarde]: escribirHora(o.horaTarde),
    [CLAVES.horaNoche]: escribirHora(o.horaNoche),
    [CLAVES.insistenciaMin]: String(o.insistenciaMin),
    [CLAVES.avisos]: o.avisos,
    [CLAVES.cuentaAtras]: o.cuentaAtras ? "1" : "0",
    [CLAVES.tema]: o.tema,
    [CLAVES.atajo]: o.atajo,
  };
}

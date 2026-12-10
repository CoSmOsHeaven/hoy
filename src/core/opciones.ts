/** Hora del día, en la zona local del dispositivo. */
export interface Hora {
  h: number;
  m: number;
}

/** Opciones de la app. De momento son fijas; en H4 se guardarán en la tabla settings. */
export interface Opciones {
  /** Hora a la que avisa algo con fecha pero sin hora. */
  horaSinHora: Hora;
  /** Hora que se entiende por "esta tarde". */
  horaTarde: Hora;
}

export const OPCIONES_POR_DEFECTO: Opciones = {
  horaSinHora: { h: 9, m: 0 },
  horaTarde: { h: 16, m: 0 },
};

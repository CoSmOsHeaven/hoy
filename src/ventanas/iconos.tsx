// Iconos pequeños en SVG, con el color del texto (currentColor).

const base = {
  width: 12,
  height: 12,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function IconoCalendario() {
  return (
    <svg {...base}>
      <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
    </svg>
  );
}

export function IconoCampana() {
  return (
    <svg {...base}>
      <path d="M4 11.5V7a4 4 0 0 1 8 0v4.5M2.5 11.5h11M6.7 14h2.6" />
    </svg>
  );
}

export function IconoReloj() {
  return (
    <svg {...base}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 5v3l2 1.5" />
    </svg>
  );
}

export function IconoImportante() {
  return (
    <svg {...base}>
      <path d="M8 2.5v7" />
      <circle cx="8" cy="12.8" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Dos controles deslizantes: los ajustes generales. */
export function IconoControles() {
  return (
    <svg {...base}>
      <path d="M2.5 5h6M12 5h1.5M2.5 11H4M7.5 11h6" />
      <circle cx="10.2" cy="5" r="1.7" />
      <circle cx="5.8" cy="11" r="1.7" />
    </svg>
  );
}

/** Dos flechas en bucle: se repite. */
export function IconoRepetir() {
  return (
    <svg {...base}>
      <path d="M3 7.5V7a3 3 0 0 1 3-3h6.5M10.5 2l2 2-2 2" />
      <path d="M13 8.5V9a3 3 0 0 1-3 3H3.5M5.5 14l-2-2 2-2" />
    </svg>
  );
}

/** Unas líneas de texto: tiene notas. */
export function IconoNotas() {
  return (
    <svg {...base}>
      <path d="M3.5 4.5h9M3.5 8h9M3.5 11.5h5.5" />
    </svg>
  );
}

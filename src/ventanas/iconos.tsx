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

export function IconoReloj() {
  return (
    <svg {...base}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 5v3l2 1.5" />
    </svg>
  );
}

export function IconoBandeja() {
  return (
    <svg {...base}>
      <path d="M2.5 9.5 4.2 3.8a1 1 0 0 1 1-.8h5.6a1 1 0 0 1 1 .8l1.7 5.7v3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" />
      <path d="M2.5 9.5h3l1 1.5h3l1-1.5h3" />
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

export function IconoInsistente() {
  return (
    <svg {...base}>
      <path d="M8 2.5a4 4 0 0 0-4 4v2.5L2.8 11h10.4L12 9V6.5a4 4 0 0 0-4-4z" />
      <path d="M6.5 13.2a1.6 1.6 0 0 0 3 0" />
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

// Notas en Markdown: utilidades que no dependen de la interfaz.

const CASILLA = /\[( |x|X)\]/g;

/**
 * Marca o desmarca la casilla ("[ ]" / "[x]") de la línea de lista que empieza en `desde`
 * (posición en el texto, la que da el árbol de Markdown). Si no hay casilla, no cambia nada.
 */
export function alternarCasilla(markdown: string, desde: number): string {
  CASILLA.lastIndex = desde;
  const m = CASILLA.exec(markdown);
  // Solo vale una casilla de esa misma línea.
  if (!m || markdown.slice(desde, m.index).includes("\n")) return markdown;
  const nueva = m[1] === " " ? "[x]" : "[ ]";
  return markdown.slice(0, m.index) + nueva + markdown.slice(m.index + 3);
}

/** Lo que se guarda: sin espacios sobrantes; vacío = sin notas. */
export function limpiarNotas(texto: string): string | null {
  const limpio = texto.replace(/\s+$/, "");
  return limpio.trim() ? limpio : null;
}

// Atajos de teclado: de una pulsación al formato del plugin ("Cmd+Shift+KeyN") y a símbolos (⌘⇧N).

/** Lo que importa de un KeyboardEvent para grabar un atajo. */
export interface Pulsacion {
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** KeyboardEvent.code: la tecla física ("KeyN", "Space"), no depende de la distribución. */
  code: string;
}

const MODIFICADORES = ["Cmd", "Ctrl", "Alt", "Shift"] as const;
const SIMBOLOS: Record<string, string> = { Cmd: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧" };
const TECLAS_SOLO_MODIFICADOR = /^(Meta|Control|Alt|Shift|OS|CapsLock|Fn)(Left|Right)?$/;
const NOMBRES: Record<string, string> = {
  Space: "Espacio",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  Enter: "↩",
  Tab: "⇥",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/**
 * Pulsación → atajo en el formato del plugin, o null si todavía no es un atajo
 * (solo modificadores) o no sirve como atajo global (sin ⌘, ⌃ ni ⌥: robaría una tecla normal).
 */
export function atajoDesdePulsacion(p: Pulsacion): string | null {
  if (TECLAS_SOLO_MODIFICADOR.test(p.code)) return null;
  if (!p.metaKey && !p.ctrlKey && !p.altKey) return null;
  const partes: string[] = [];
  if (p.metaKey) partes.push("Cmd");
  if (p.ctrlKey) partes.push("Ctrl");
  if (p.altKey) partes.push("Alt");
  if (p.shiftKey) partes.push("Shift");
  partes.push(p.code);
  return partes.join("+");
}

/** "Cmd+Shift+KeyN" → ["⌘", "⇧", "N"], en el orden de macOS (⌃ ⌥ ⇧ ⌘). */
export function teclasDeAtajo(atajo: string): string[] {
  const partes = atajo.split("+").map((p) => p.trim());
  const tecla = partes.find((p) => !(MODIFICADORES as readonly string[]).includes(p)) ?? "";
  const orden = ["Ctrl", "Alt", "Shift", "Cmd"];
  const modificadores = orden.filter((m) => partes.includes(m)).map((m) => SIMBOLOS[m]);
  return [...modificadores, nombreDeTecla(tecla)];
}

function nombreDeTecla(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return NOMBRES[code] ?? code;
}

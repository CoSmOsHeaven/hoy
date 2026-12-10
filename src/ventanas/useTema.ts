import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Tema } from "../core/opciones";
import { repo } from "../data/repo";

const APARIENCIA = { sistema: null, claro: "light", oscuro: "dark" } as const satisfies Record<Tema, unknown>;

/**
 * Aplica el tema de las opciones a esta ventana. Cambia la apariencia de la ventana de
 * macOS: el cristal y `prefers-color-scheme` (los colores de estilos.css) la siguen.
 * Se reaplica cuando cambian las opciones, desde cualquier ventana.
 */
export function useTema() {
  useEffect(() => {
    const aplicar = () =>
      repo.opciones
        .leer()
        .then((o) => getCurrentWindow().setTheme(APARIENCIA[o.tema]))
        .catch(() => {});
    aplicar();
    const dejar = repo.opciones.alCambiar(aplicar);
    return () => {
      dejar.then((fn) => fn());
    };
  }, []);
}

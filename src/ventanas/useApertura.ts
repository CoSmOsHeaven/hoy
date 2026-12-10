import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Variants } from "motion/react-sync";

/**
 * Sigue si la ventana está abierta (con foco) para animar su entrada.
 * Al perder el foco el contenido se oculta al instante: macOS enseña la ventana
 * con su último fotograma, y así al reabrir no hay un destello del estado anterior.
 */
export function useApertura(alAbrir?: () => void): "visible" | "oculta" {
  const [abierta, setAbierta] = useState(false);
  const alAbrirRef = useRef(alAbrir);
  alAbrirRef.current = alAbrir;

  useEffect(() => {
    const dejarDeEscuchar = getCurrentWindow().onFocusChanged(({ payload: enfocada }) => {
      setAbierta(enfocada);
      if (enfocada) alAbrirRef.current?.();
    });
    return () => {
      dejarDeEscuchar.then((fn) => fn());
    };
  }, []);

  return abierta ? "visible" : "oculta";
}

/** Entrada de la ventana: fundido con una caída y escala ligeras. La salida es instantánea. */
export const ENTRADA_VENTANA: Variants = {
  oculta: { opacity: 0, y: -8, scale: 0.98, transition: { duration: 0 } },
  visible: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 520, damping: 34 } },
};

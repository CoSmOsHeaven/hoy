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

/**
 * Entrada de la ventana: un fundido corto con una caída mínima, sin escala.
 * El contenido llega unos milisegundos después que la ventana (espera al evento de foco),
 * así que la entrada tiene que ser suave: un muelle con escala se veía como un latigazo.
 * La salida es instantánea.
 */
export const ENTRADA_VENTANA: Variants = {
  oculta: { opacity: 0, y: -4, transition: { duration: 0 } },
  visible: { opacity: 1, y: 0, transition: { duration: 0.16, ease: [0.2, 0.8, 0.2, 1] } },
};

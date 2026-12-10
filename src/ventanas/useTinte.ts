import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { tinteDeLaHora } from "../core/dia";

/** Color con el que se tiñe el cristal según la hora: se recalcula cada minuto y al enfocar la ventana. */
export function useTinte(): string {
  const [tinte, setTinte] = useState(() => tinteDeLaHora(new Date()));
  useEffect(() => {
    const aplicar = () => setTinte(tinteDeLaHora(new Date()));
    const intervalo = window.setInterval(aplicar, 60_000);
    const dejar = getCurrentWindow().onFocusChanged(({ payload }) => payload && aplicar());
    return () => {
      clearInterval(intervalo);
      dejar.then((fn) => fn());
    };
  }, []);
  return tinte;
}

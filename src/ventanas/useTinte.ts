import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { tinteDeLaHora } from "../core/dia";

/** Tiñe el cristal según la hora (variable CSS --tinte): se actualiza cada minuto y al abrir. */
export function useTinte() {
  useEffect(() => {
    const aplicar = () =>
      document.documentElement.style.setProperty("--tinte", tinteDeLaHora(new Date()));
    aplicar();
    const intervalo = window.setInterval(aplicar, 60_000);
    const dejar = getCurrentWindow().onFocusChanged(({ payload }) => payload && aplicar());
    return () => {
      clearInterval(intervalo);
      dejar.then((fn) => fn());
    };
  }, []);
}

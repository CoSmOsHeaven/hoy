// Acciones de los avisos (Hecho, +10 min, Mañana). Las recibe Rust desde la notificación
// y las reenvía al panel, que las aplica aquí a través del repo (regla 6).
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { repo } from "../data/repo";

/** Lo que manda src-tauri/src/avisos.rs con el evento "accion-aviso". */
interface AccionDeAviso {
  accion: "hecho" | "mas10" | "manana";
  item_id: string;
}

const MINUTOS_AL_POSPONER = 10;

/** Empieza a escuchar las acciones. Devuelve cómo dejar de hacerlo. */
export function escucharAccionesDeAvisos() {
  return getCurrentWebviewWindow().listen<AccionDeAviso>("accion-aviso", ({ payload }) => {
    const { accion, item_id } = payload;
    const aplicar =
      accion === "hecho"
        ? repo.items.completar(item_id)
        : accion === "mas10"
          ? repo.items.posponer(item_id, MINUTOS_AL_POSPONER)
          : accion === "manana"
            ? repo.items.aManana(item_id)
            : Promise.resolve();
    aplicar.catch((e) => console.error(`No se pudo aplicar «${accion}» a ${item_id}:`, e));
  });
}

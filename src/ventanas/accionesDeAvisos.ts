// Lo que llega de los avisos. Rust recibe la respuesta a la notificación y la reenvía al
// panel, que la aplica aquí a través del repo (regla 6).
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { repo } from "../data/repo";

/** Lo que manda src-tauri/src/avisos.rs con el evento "accion-aviso". */
interface AccionDeAviso {
  /** "hecho": botón del aviso. "abrir": clic en el aviso (el panel ya se está abriendo). */
  accion: "hecho" | "abrir";
  item_id: string;
}

/** Empieza a escuchar. `alAbrir` recibe el elemento del aviso pulsado. Devuelve cómo dejar de hacerlo. */
export function escucharAccionesDeAvisos(alAbrir: (itemId: string) => void) {
  return getCurrentWebviewWindow().listen<AccionDeAviso>("accion-aviso", ({ payload }) => {
    const { accion, item_id } = payload;
    if (accion === "abrir") return alAbrir(item_id);
    if (accion === "hecho") {
      repo.items.completar(item_id).catch((e) => console.error(`No se pudo completar ${item_id}:`, e));
    }
  });
}

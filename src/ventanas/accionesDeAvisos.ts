// Lo que se responde a un aviso, en la tarjeta de Halo o en la notificación de macOS. Rust lo
// reenvía al panel, que lo aplica a través del repo (regla 6) para que ⌘Z lo pueda deshacer.
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

/** "abrir": clic en el aviso (el panel ya se está abriendo). El resto son sus botones. */
export type AccionDeAviso = "abrir" | "hecho" | "posponer" | "tarde" | "noche" | "manana";

/** Empieza a escuchar lo que manda src-tauri/src/avisos.rs. Devuelve cómo dejar de hacerlo. */
export function escucharAccionesDeAvisos(alResponder: (accion: AccionDeAviso, itemId: string) => void) {
  return getCurrentWebviewWindow().listen<{ accion: AccionDeAviso; item_id: string }>("accion-aviso", ({ payload }) =>
    alResponder(payload.accion, payload.item_id),
  );
}

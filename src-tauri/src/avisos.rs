//! Avisos: notificaciones de macOS.
//!
//! La prueba del inicio de H3 confirmó que el plugin de notificaciones muestra acciones
//! en macOS (en un menú "Opciones") y que la app recibe cuál se pulsa. Las acciones
//! Hecho, +10 min y Mañana se activan en H4; de momento los avisos no las llevan, y un
//! clic en el aviso abre el panel.

use std::hash::{DefaultHasher, Hash, Hasher};

use tauri::{AppHandle, Runtime};
use tauri_plugin_notification::{Action, ActionType, NotificationExt};

/// Tipo de acción para los avisos (se usará en H4).
const TIPO_AVISO: &str = "aviso";

/// Lo que el plugin informa cuando se hace clic en el aviso, no en una acción.
const CLIC_EN_AVISO: &str = "tap";

/// Registra las acciones de los avisos y qué hacer cuando se pulsan.
pub fn registrar(app: &AppHandle) -> tauri_plugin_notification::Result<()> {
    let notificaciones = app.notification();
    notificaciones.register_action_types(vec![
        ActionType::builder(TIPO_AVISO)
            .actions(vec![
                Action::builder("hecho", "Hecho").build(),
                Action::builder("mas10", "+10 min").build(),
                Action::builder("manana", "Mañana").build(),
            ])
            .build(),
    ])?;

    let app = app.clone();
    notificaciones.on_action(move |pulsada| {
        let item = pulsada
            .notification()
            .and_then(|n| n.extra().get("item_id").cloned());
        println!("[avisos] acción '{}' (item {item:?})", pulsada.action_id());
        if pulsada.action_id() == CLIC_EN_AVISO {
            crate::bandeja::abrir_panel(&app);
        }
    })?;
    Ok(())
}

/// Muestra el aviso de un elemento.
pub fn lanzar<R: Runtime>(app: &AppHandle<R>, item_id: &str, titulo: &str, cuerpo: &str) {
    let resultado = app
        .notification()
        .builder()
        .id(id_de_notificacion(item_id))
        .title(titulo)
        .body(cuerpo)
        .extra("item_id", item_id)
        .show();
    println!("[avisos] aviso de '{titulo}' ({cuerpo}): {resultado:?}");
}

/// Las notificaciones se identifican con un i32: se deriva del id del elemento, de forma
/// estable, para que el mismo elemento reemplace su aviso anterior en vez de apilarlo.
fn id_de_notificacion(item_id: &str) -> i32 {
    let mut hasher = DefaultHasher::new();
    item_id.hash(&mut hasher);
    hasher.finish() as i32
}

/// Lanza un aviso de ejemplo con las acciones (entrada "Probar aviso" del menú del icono).
/// Solo mientras dura H3.
pub fn probar(app: &AppHandle) {
    let resultado = app
        .notification()
        .builder()
        .id(1)
        .title("Llamar a Pepe")
        .body("Hoy, 10:00")
        .action_type_id(TIPO_AVISO)
        .show();
    println!("[avisos] aviso de prueba lanzado: {resultado:?}");
}

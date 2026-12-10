//! Avisos: notificaciones de macOS.
//!
//! Cada aviso lleva un único botón, Hecho: con más de una acción, macOS las mete en un
//! menú "Opciones" y responder cuesta dos clics. Para posponer (+10 min, Mañana), un clic
//! en el aviso abre el panel con ese elemento seleccionado.
//!
//! Rust no aplica nada: reenvía al panel la acción ("hecho") o el clic ("abrir"), y el
//! panel lo aplica a través de src/data/repo.ts (regla 6: un único acceso a los datos,
//! donde irá la cola de sincronización).

use std::hash::{DefaultHasher, Hash, Hasher};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_notification::{Action, ActionType, NotificationExt};

use crate::bandeja::VENTANA_PANEL;

/// Tipo de acción que llevan los avisos.
const TIPO_AVISO: &str = "aviso";

/// Evento con el que el panel recibe la acción (src/ventanas/accionesDeAvisos.ts).
const EVENTO_ACCION: &str = "accion-aviso";

#[derive(Clone, Serialize)]
struct AccionDeAviso {
    accion: String,
    item_id: String,
}

/// Lo que el plugin informa cuando se hace clic en el aviso, no en una acción.
const CLIC_EN_AVISO: &str = "tap";

/// Registra las acciones de los avisos y qué hacer cuando se pulsan.
pub fn registrar(app: &AppHandle) -> tauri_plugin_notification::Result<()> {
    let notificaciones = app.notification();
    notificaciones.register_action_types(vec![
        ActionType::builder(TIPO_AVISO)
            .actions(vec![Action::builder("hecho", "Hecho").build()])
            .build(),
    ])?;

    let app = app.clone();
    notificaciones.on_action(move |pulsada| {
        let item = pulsada
            .notification()
            .and_then(|n| n.extra().get("item_id").cloned());
        println!("[avisos] acción '{}' (item {item:?})", pulsada.action_id());
        let es_clic = pulsada.action_id() == CLIC_EN_AVISO;
        if es_clic {
            crate::bandeja::abrir_panel(&app);
        }
        if let Some(serde_json::Value::String(item_id)) = item {
            let accion = AccionDeAviso {
                accion: if es_clic {
                    "abrir"
                } else {
                    pulsada.action_id()
                }
                .to_owned(),
                item_id,
            };
            if let Err(e) = app.emit_to(VENTANA_PANEL, EVENTO_ACCION, accion) {
                eprintln!("[avisos] no se pudo pasar la acción al panel: {e}");
            }
        }
    })?;
    Ok(())
}

/// Sonido del aviso: el que tengas elegido en macOS como sonido de alerta.
/// Sin esto el plugin no pide ninguno y el aviso llega en silencio.
const SONIDO: &str = "NSUserNotificationDefaultSoundName";

/// Muestra el aviso de un elemento.
pub fn lanzar<R: Runtime>(app: &AppHandle<R>, item_id: &str, titulo: &str, cuerpo: &str) {
    let resultado = app
        .notification()
        .builder()
        .id(id_de_notificacion(item_id))
        .title(titulo)
        .body(cuerpo)
        .extra("item_id", item_id)
        .sound(SONIDO)
        .action_type_id(TIPO_AVISO)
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

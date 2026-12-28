//! Ventana de ajustes ("opciones" en el código).
//! Las opciones las lee y guarda el frontend a través del repo; aquí solo se abre y cierra.

use tauri::{AppHandle, Manager, Runtime};

use crate::tarjeta::{self, Aviso};
use crate::{avisos, ventanas};

pub const VENTANA_OPCIONES: &str = "opciones";

pub fn abrir<R: Runtime>(app: &AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_OPCIONES) {
        let _ = ventana.center();
        ventanas::mostrar(&ventana);
    }
}

/// Oculta la ventana (no la cierra: se reutiliza la próxima vez).
pub fn cerrar<R: Runtime>(app: &AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_OPCIONES) {
        ventanas::ocultar(app, &ventana);
    }
}

/// ⌘, desde el panel.
#[tauri::command]
pub fn abrir_opciones<R: Runtime>(app: AppHandle<R>) {
    abrir(&app);
}

/// Esc en la ventana de ajustes.
#[tauri::command]
pub fn cerrar_opciones<R: Runtime>(app: AppHandle<R>) {
    cerrar(&app);
}

/// "Enviar aviso de prueba": sale como saldría uno de verdad, sin tocar los datos.
#[tauri::command]
pub fn probar_aviso<R: Runtime>(app: AppHandle<R>, de_halo: bool) {
    let ahora = chrono::Utc::now();
    let aviso = Aviso {
        item_id: avisos::PRUEBA.to_owned(),
        titulo: "Aviso de prueba".to_owned(),
        cuando: ahora
            .with_timezone(&chrono::Local)
            .format("Hoy, %H:%M")
            .to_string(),
        importante: false,
        insistente: false,
        momento: ahora,
    };
    if de_halo {
        tarjeta::lanzar(&app, aviso);
    } else {
        avisos::lanzar(&app, &aviso.item_id, &aviso.titulo, &aviso.cuando);
    }
}

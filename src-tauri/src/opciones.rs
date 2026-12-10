//! Ventana de opciones (hora sin hora, "esta tarde", insistencia y atajo).
//! Las opciones las lee y guarda el frontend a través del repo; aquí solo se abre y cierra.

use tauri::{AppHandle, Manager, Runtime};

use crate::ventanas;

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

/// Esc en la ventana de opciones.
#[tauri::command]
pub fn cerrar_opciones<R: Runtime>(app: AppHandle<R>) {
    cerrar(&app);
}

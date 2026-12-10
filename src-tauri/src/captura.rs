//! Atajo global y ventana de captura.

use tauri::{AppHandle, Manager, Runtime, plugin::TauriPlugin};
use tauri_plugin_global_shortcut::{Builder, ShortcutState};

use crate::ventanas;

pub const VENTANA_CAPTURA: &str = "captura";

/// Atajo que abre y cierra la captura. Cámbialo aquí.
/// ⌥Space: el más cómodo. Ojo: lo suelen coger Raycast, Alfred, ChatGPT o la terminal
/// rápida de Ghostty. Descartados: ⌘⇧N (Finder, "Nueva carpeta"), ⌃⌥Space (macOS, cambiar
/// de idioma del teclado) y ⌃Space (autocompletado en VS Code y JetBrains).
/// Formato: modificadores (Cmd, Ctrl, Alt, Shift, CmdOrCtrl) + tecla, separados por "+".
pub const ATAJO_CAPTURA: &str = "Alt+Space";

/// Plugin de atajos globales con el atajo de captura ya registrado.
pub fn plugin_atajos<R: Runtime>() -> TauriPlugin<R> {
    Builder::new()
        .with_shortcuts([ATAJO_CAPTURA])
        .expect("ATAJO_CAPTURA no es un atajo válido")
        .with_handler(|app, _atajo, evento| {
            if evento.state() == ShortcutState::Pressed {
                alternar(app);
            }
        })
        .build()
}

fn alternar<R: Runtime>(app: &AppHandle<R>) {
    let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA) else {
        return;
    };
    if ventana.is_visible().unwrap_or(false) {
        ventanas::ocultar(app, &ventana);
    } else {
        let _ = ventana.center();
        let _ = ventana.show();
        let _ = ventana.set_focus();
    }
}

/// Esc en la ventana de captura.
#[tauri::command]
pub fn cerrar_captura<R: Runtime>(app: AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA) {
        ventanas::ocultar(&app, &ventana);
    }
}

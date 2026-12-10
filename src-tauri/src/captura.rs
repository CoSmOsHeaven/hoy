//! Atajo global y ventana de captura.

use tauri::{plugin::TauriPlugin, AppHandle, Manager, Runtime, WebviewWindow};
use tauri_plugin_global_shortcut::{Builder, ShortcutState};

use crate::bandeja::VENTANA_PANEL;

pub const VENTANA_CAPTURA: &str = "captura";

/// Atajo que abre y cierra la captura. Cámbialo aquí.
/// ⌘⇧N lo usa Finder ("Nueva carpeta") y ⌥Space suelen cogerlo Raycast, Alfred o ChatGPT.
/// Formato: modificadores (Cmd, Ctrl, Alt, Shift, CmdOrCtrl) + tecla, separados por "+".
pub const ATAJO_CAPTURA: &str = "Ctrl+Alt+Space";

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
        cerrar(app, &ventana);
    } else {
        let _ = ventana.center();
        let _ = ventana.show();
        let _ = ventana.set_focus();
    }
}

/// Oculta la captura y devuelve el foco a la app de la que venías.
fn cerrar<R: Runtime>(app: &AppHandle<R>, ventana: &WebviewWindow<R>) {
    let _ = ventana.hide();
    // Si el panel está abierto, no ocultamos la app entera (se iría con ella).
    #[cfg(target_os = "macos")]
    {
        let panel_visible = app
            .get_webview_window(VENTANA_PANEL)
            .and_then(|p| p.is_visible().ok())
            .unwrap_or(false);
        if !panel_visible {
            let _ = app.hide();
        }
    }
}

/// Esc en la ventana de captura.
#[tauri::command]
pub fn cerrar_captura<R: Runtime>(app: AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA) {
        cerrar(&app, &ventana);
    }
}

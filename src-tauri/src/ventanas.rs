//! Utilidades comunes a las ventanas.

use tauri::{AppHandle, Manager, Runtime, WebviewWindow};

/// Oculta una ventana y, si ya no queda ninguna visible, devuelve el foco
/// a la app de la que venías (en macOS, ocultando la app entera).
pub fn ocultar<R: Runtime>(app: &AppHandle<R>, ventana: &WebviewWindow<R>) {
    let _ = ventana.hide();
    #[cfg(target_os = "macos")]
    {
        let queda_alguna = app
            .webview_windows()
            .values()
            .any(|v| v.is_visible().unwrap_or(false));
        if !queda_alguna {
            let _ = app.hide();
        }
    }
}

//! Utilidades comunes a las ventanas.

use tauri::{AppHandle, Manager, Runtime, WebviewWindow};

/// Radio de las esquinas. Debe coincidir con `windowEffects.radius` en tauri.conf.json.
#[cfg(target_os = "macos")]
const RADIO_ESQUINAS: f64 = 16.0;

/// Muestra una ventana, le da el foco y redondea su sombra.
pub fn mostrar<R: Runtime>(ventana: &WebviewWindow<R>) {
    let _ = ventana.show();
    let _ = ventana.set_focus();
    #[cfg(target_os = "macos")]
    redondear(ventana);
}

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

/// Redondea la ventana de verdad. El cristal (windowEffects) ya se dibuja redondeado,
/// pero la ventana sigue siendo un rectángulo y macOS le pone sombra y borde
/// rectangulares: se veía un recuadro detrás de las esquinas. Aquí la ventana pasa a
/// ser no opaca, su contenido se recorta con esquinas redondeadas y se recalcula la
/// sombra, que entonces sigue la forma redondeada.
///
/// Toca AppKit, que solo admite llamadas desde el hilo principal: por eso va dentro
/// de `run_on_main_thread` (el atajo global, por ejemplo, no garantiza ese hilo).
#[cfg(target_os = "macos")]
pub fn redondear<R: Runtime>(ventana: &WebviewWindow<R>) {
    use objc2_app_kit::{NSColor, NSWindow};

    let copia = ventana.clone();
    let _ = ventana.run_on_main_thread(move || {
        let Ok(puntero) = copia.ns_window() else {
            return;
        };
        // SAFETY: Tauri nos da el NSWindow vivo de esta ventana y estamos en el hilo principal.
        let ns_window: &NSWindow = unsafe { &*(puntero as *const NSWindow) };
        ns_window.setOpaque(false);
        ns_window.setBackgroundColor(Some(&NSColor::clearColor()));
        if let Some(contenido) = ns_window.contentView() {
            contenido.setWantsLayer(true);
            if let Some(capa) = contenido.layer() {
                capa.setCornerRadius(RADIO_ESQUINAS);
                capa.setMasksToBounds(true);
            }
        }
        ns_window.invalidateShadow();
    });
}

/// Un toque en el trackpad (Force Touch), como el de macOS al alinear ventanas.
/// Se nota solo con el dedo en el trackpad; si no, no pasa nada.
#[tauri::command]
pub fn toque_haptico<R: Runtime>(app: AppHandle<R>) {
    #[cfg(target_os = "macos")]
    let _ = app.run_on_main_thread(|| {
        use objc2_app_kit::{
            NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime,
            NSHapticFeedbackPerformer,
        };
        NSHapticFeedbackManager::defaultPerformer().performFeedbackPattern_performanceTime(
            NSHapticFeedbackPattern::LevelChange,
            NSHapticFeedbackPerformanceTime::Now,
        );
    });
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

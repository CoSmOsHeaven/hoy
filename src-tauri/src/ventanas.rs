//! Utilidades comunes a las ventanas.

use tauri::{AppHandle, Manager, Runtime, WebviewWindow};

/// Radio de las esquinas. Debe coincidir con `windowEffects.radius` en tauri.conf.json.
#[cfg(target_os = "macos")]
const RADIO_ESQUINAS: f64 = 16.0;

/// Muestra una ventana con un fundido, le da el foco y redondea su sombra.
pub fn mostrar<R: Runtime>(ventana: &WebviewWindow<R>) {
    #[cfg(target_os = "macos")]
    con_ns_window(ventana, |w| w.setAlphaValue(0.0));
    let _ = ventana.show();
    let _ = ventana.set_focus();
    #[cfg(target_os = "macos")]
    {
        redondear(ventana);
        con_ns_window(ventana, fundir_entrada);
    }
}

/// Duración del fundido de entrada, en segundos.
#[cfg(target_os = "macos")]
const FUNDIDO_ENTRADA: f64 = 0.18;

/// Al aparecer, macOS no anima la ventana (la app estaba oculta y vuelve de golpe):
/// se pone transparente antes de enseñarla y aquí se lleva a opaca con el `animator`
/// de AppKit, que interpola el cambio dentro de un grupo de animación.
#[cfg(target_os = "macos")]
fn fundir_entrada(w: &objc2_app_kit::NSWindow) {
    use objc2_app_kit::{NSAnimatablePropertyContainer, NSAnimationContext};
    NSAnimationContext::beginGrouping();
    NSAnimationContext::currentContext().setDuration(FUNDIDO_ENTRADA);
    w.animator().setAlphaValue(1.0);
    NSAnimationContext::endGrouping();
}

/// Ejecuta `f` con el NSWindow de la ventana en el hilo principal (AppKit solo admite ese hilo).
/// Las tareas van en orden por la misma cola que `show()`, así que el orden se respeta.
#[cfg(target_os = "macos")]
pub fn con_ns_window<R: Runtime>(
    ventana: &WebviewWindow<R>,
    f: impl FnOnce(&objc2_app_kit::NSWindow) + Send + 'static,
) {
    let copia = ventana.clone();
    let _ = ventana.run_on_main_thread(move || {
        if let Ok(puntero) = copia.ns_window() {
            // SAFETY: Tauri nos da el NSWindow vivo de esta ventana y estamos en el hilo principal.
            f(unsafe { &*(puntero as *const objc2_app_kit::NSWindow) });
        }
    });
}

/// Oculta una ventana y, si ya no queda ninguna visible, devuelve el foco
/// a la app de la que venías (en macOS, ocultando la app entera).
pub fn ocultar<R: Runtime>(app: &AppHandle<R>, ventana: &WebviewWindow<R>) {
    let _ = ventana.hide();
    #[cfg(target_os = "macos")]
    {
        let queda_alguna = app
            .webview_windows()
            .iter()
            // El vuelo es solo un adorno: que se vea no debe retener el foco.
            .any(|(nombre, v)| {
                nombre != crate::vuelo::VENTANA_VUELO && v.is_visible().unwrap_or(false)
            });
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
/// También le da la animación nativa de macOS al aparecer y desaparecer (un fundido
/// rápido, como el de los paneles del sistema): sin ella, la ventana salía de golpe.
///
/// Toca AppKit, que solo admite llamadas desde el hilo principal: por eso va dentro
/// de `run_on_main_thread` (el atajo global, por ejemplo, no garantiza ese hilo).
#[cfg(target_os = "macos")]
pub fn redondear<R: Runtime>(ventana: &WebviewWindow<R>) {
    use objc2_app_kit::{NSColor, NSWindow, NSWindowAnimationBehavior};

    let copia = ventana.clone();
    let _ = ventana.run_on_main_thread(move || {
        let Ok(puntero) = copia.ns_window() else {
            return;
        };
        // SAFETY: Tauri nos da el NSWindow vivo de esta ventana y estamos en el hilo principal.
        let ns_window: &NSWindow = unsafe { &*(puntero as *const NSWindow) };
        ns_window.setOpaque(false);
        ns_window.setBackgroundColor(Some(&NSColor::clearColor()));
        ns_window.setAnimationBehavior(NSWindowAnimationBehavior::UtilityWindow);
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

/// Deja que la ventana salga en el escritorio en el que estás, también sobre una app a
/// pantalla completa. Sin esto, macOS la abre en el escritorio de siempre y no se ve.
///
/// `flotante`: la captura y el panel están en todos los escritorios. Ajustes es una ventana
/// normal: se muda a este al abrirla y se queda en él.
#[cfg(target_os = "macos")]
pub fn seguir_al_escritorio<R: Runtime>(ventana: &WebviewWindow<R>, flotante: bool) {
    use objc2_app_kit::NSWindowCollectionBehavior as Espacios;
    let modo = if flotante {
        // Sin CanJoinAllApplications, una ventana sin marco dice que está visible y con el foco,
        // pero no sale sobre las apps a pantalla completa. MoveToActiveSpace sí la enseña, pero
        // con dos pantallas la descoloca.
        Espacios::CanJoinAllSpaces | Espacios::CanJoinAllApplications
    } else {
        Espacios::MoveToActiveSpace
    };
    con_ns_window(ventana, move |w| {
        w.setCollectionBehavior(w.collectionBehavior() | modo | Espacios::FullScreenAuxiliary);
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

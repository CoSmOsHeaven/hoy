//! El vuelo: al guardar, el anillo de la captura se vuelve un punto de luz que sube hasta el icono de la barra.
//!
//! Se pinta en una ventana transparente que ocupa la pantalla. No recibe clics ni foco, así
//! que nunca molesta a la app en la que estés: la captura se cierra al instante y la luz
//! viaja después. Aquí se coloca la ventana; la animación está en src/ventanas/Vuelo.tsx.

use serde::Serialize;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Runtime, WebviewWindow};

use crate::geometria::{self, Punto, Zona};
use crate::{bandeja, captura::VENTANA_CAPTURA, ventanas};

pub const VENTANA_VUELO: &str = "vuelo";

/// Evento con el que la ventana recibe de dónde a dónde va la luz.
const EVENTO_VUELO: &str = "vuelo";

#[derive(Clone, Serialize)]
struct DatosDelVuelo {
    desde: Punto,
    hasta: Punto,
    /// Color de la luz ("importante", "tiempo" o "neutro"): lo decide la captura.
    tono: String,
}

/// Ajustes de la ventana que no están en tauri.conf.json. Se llama una vez, al arrancar.
pub fn preparar<R: Runtime>(app: &AppHandle<R>) {
    let Some(ventana) = app.get_webview_window(VENTANA_VUELO) else {
        return;
    };
    let _ = ventana.set_ignore_cursor_events(true);
    #[cfg(target_os = "macos")]
    ventanas::con_ns_window(&ventana, |w| {
        use objc2_app_kit::{NSStatusWindowLevel, NSWindowCollectionBehavior as Espacios};
        // Por encima de la barra de menú: la luz tiene que llegar hasta el icono.
        w.setLevel(NSStatusWindowLevel);
        // Al cerrar la captura se oculta la app para devolver el foco: esta ventana se queda.
        w.setCanHide(false);
        w.setCollectionBehavior(
            // CanJoinAllApplications: sin él no se ve sobre las apps a pantalla completa.
            Espacios::CanJoinAllSpaces
                | Espacios::CanJoinAllApplications
                | Espacios::FullScreenAuxiliary
                | Espacios::Stationary
                | Espacios::IgnoresCycle,
        );
    });
}

/// Centro del icono dentro de `pantalla` (la de la captura). Si el icono que conocemos está en
/// otra, se usa el mismo hueco contado desde la derecha: macOS repite la barra en cada pantalla.
fn destino(icono: Punto, pantalla_icono: Zona, pantalla: Zona) -> Punto {
    let desde_la_derecha = pantalla_icono.x + pantalla_icono.ancho - icono.x;
    Punto {
        x: (pantalla.ancho - desde_la_derecha).max(0.0),
        y: icono.y - pantalla_icono.y,
    }
}

fn calcular<R: Runtime>(
    app: &AppHandle<R>,
    captura: &WebviewWindow<R>,
    anillo: Punto,
) -> Option<(Zona, Punto, Punto)> {
    let pantalla = Zona::de_monitor(&captura.current_monitor().ok()??);
    let escala = captura.scale_factor().ok()?;
    let pos = captura.outer_position().ok()?.to_logical::<f64>(escala);

    let anillo_barra = bandeja::anillo(app)?;
    let pantalla_icono = geometria::pantalla_de(anillo_barra, &geometria::pantallas(app))?;
    let hasta = destino(anillo_barra.centro(), pantalla_icono, pantalla);

    let desde = Punto {
        x: pos.x - pantalla.x + anillo.x,
        y: pos.y - pantalla.y + anillo.y,
    };
    Some((pantalla, desde, hasta))
}

/// Lanza la luz desde el anillo de la captura (que aún está abierta) hasta el icono.
/// `x` e `y`: centro del anillo dentro de la ventana de captura, en puntos.
#[tauri::command]
pub fn volar_al_icono<R: Runtime>(app: AppHandle<R>, x: f64, y: f64, tono: String) {
    let (Some(captura), Some(ventana)) = (
        app.get_webview_window(VENTANA_CAPTURA),
        app.get_webview_window(VENTANA_VUELO),
    ) else {
        return;
    };
    let Some((pantalla, desde, hasta)) = calcular(&app, &captura, Punto { x, y }) else {
        eprintln!("[vuelo] no se sabe dónde está el icono: sin animación");
        return;
    };
    let _ = ventana.set_size(LogicalSize::new(pantalla.ancho, pantalla.alto));
    let _ = ventana.set_position(LogicalPosition::new(pantalla.x, pantalla.y));
    // No vale show(): da el foco a la ventana y se lo quitaría a la captura o a tu app.
    #[cfg(target_os = "macos")]
    ventanas::con_ns_window(&ventana, |w| w.orderFrontRegardless());
    let _ = app.emit_to(
        VENTANA_VUELO,
        EVENTO_VUELO,
        DatosDelVuelo { desde, hasta, tono },
    );
}

/// La última luz ha llegado: se esconde la ventana.
#[tauri::command]
pub fn terminar_vuelo<R: Runtime>(app: AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_VUELO) {
        let _ = ventana.hide();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PORTATIL: Zona = Zona {
        x: 0.0,
        y: 0.0,
        ancho: 1512.0,
        alto: 982.0,
    };
    const EXTERNA: Zona = Zona {
        x: 1512.0,
        y: -200.0,
        ancho: 2560.0,
        alto: 1440.0,
    };

    #[test]
    fn en_la_misma_pantalla_va_al_icono() {
        let icono = Punto { x: 1200.0, y: 16.0 };
        assert_eq!(destino(icono, PORTATIL, PORTATIL), icono);
    }

    #[test]
    fn en_otra_pantalla_conserva_la_distancia_a_la_derecha() {
        let icono = Punto { x: 1212.0, y: 16.0 };
        assert_eq!(
            destino(icono, PORTATIL, EXTERNA),
            Punto { x: 2260.0, y: 16.0 }
        );
        let icono = Punto {
            x: 3772.0,
            y: -184.0,
        };
        assert_eq!(
            destino(icono, EXTERNA, PORTATIL),
            Punto { x: 1212.0, y: 16.0 }
        );
    }
}

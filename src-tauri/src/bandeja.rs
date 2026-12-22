//! Icono de la barra de menú (bandeja del sistema) y panel (vista Hoy).

use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, LogicalPosition, Manager, Runtime, WebviewWindow,
    image::Image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

use tauri_plugin_positioner::{Position, WindowExt};

use crate::actualizaciones;
use crate::icono::{self, EstadoDelDia};
use crate::ventanas;

pub const VENTANA_PANEL: &str = "panel";

/// Cuándo se cerró el panel por perder el foco. Al hacer clic en el icono con el
/// panel abierto, primero pierde el foco (y se cierra) y luego llega el clic: sin
/// esto, el clic lo volvería a abrir. Se guarda como estado de la app (`app.manage`).
#[derive(Default)]
pub struct CierrePorFoco(Mutex<Option<Instant>>);

/// Dónde está el icono en la barra (en píxeles de su pantalla), según el último evento.
/// Sirve para abrir el panel debajo también cuando no viene de un clic (un aviso).
#[derive(Default)]
pub struct RectIcono(Mutex<Option<tauri::Rect>>);

/// Separación mínima del panel con los bordes de la pantalla.
const MARGEN_BORDE: f64 = 8.0;

/// Un clic en el icono que llegue antes de este margen se toma como "cerrar".
const MARGEN_CLIC_TRAS_CIERRE: Duration = Duration::from_millis(300);

/// El panel se cierra solo al hacer clic fuera o cambiar de app.
/// No oculta la app: el foco ya se ha ido a otra.
pub fn al_perder_foco<R: Runtime>(panel: &tauri::Window<R>) {
    let _ = panel.hide();
    *panel.state::<CierrePorFoco>().0.lock().unwrap() = Some(Instant::now());
}

/// Crea el icono de la bandeja. Clic izquierdo: abre o cierra el panel.
/// Clic derecho: menú con Opciones, actualizaciones y "Salir" (sin Dock, es la única forma de cerrar la app).
pub fn crear(app: &AppHandle) -> tauri::Result<()> {
    let opciones = MenuItem::with_id(app, "opciones", "Opciones…", true, Some("CmdOrCtrl+,"))?;
    let actualizar = MenuItem::with_id(
        app,
        actualizaciones::ID_MENU,
        actualizaciones::TEXTO_BUSCAR,
        true,
        None::<&str>,
    )?;
    let salir = MenuItem::with_id(app, "salir", "Salir de Halo", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&opciones, &actualizar, &salir])?;
    app.manage(actualizaciones::Actualizaciones::new(actualizar));

    TrayIconBuilder::with_id("principal")
        // "Template": macOS lo tiñe según el modo claro u oscuro.
        .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
        .tooltip("Halo")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "opciones" => crate::opciones::abrir(app),
            actualizaciones::ID_MENU => actualizaciones::al_pulsar(app),
            "salir" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // El positioner necesita ver los eventos para saber dónde está el icono.
            tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);
            if let TrayIconEvent::Click { rect, .. }
            | TrayIconEvent::Enter { rect, .. }
            | TrayIconEvent::Move { rect, .. } = &event
            {
                *tray.app_handle().state::<RectIcono>().0.lock().unwrap() = Some(*rect);
            }
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                alternar_panel(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn alternar_panel(app: &AppHandle) {
    let Some(panel) = app.get_webview_window(VENTANA_PANEL) else {
        return;
    };
    let recien_cerrado = app
        .state::<CierrePorFoco>()
        .0
        .lock()
        .unwrap()
        .is_some_and(|cuando| cuando.elapsed() < MARGEN_CLIC_TRAS_CIERRE);
    if panel.is_visible().unwrap_or(false) {
        ventanas::ocultar(app, &panel);
    } else if !recien_cerrado {
        colocar_bajo_el_icono(app, &panel);
        ventanas::mostrar(&panel);
    }
}

/// Abre el panel bajo el icono (p. ej. al hacer clic en un aviso).
pub fn abrir_panel(app: &AppHandle) {
    if let Some(panel) = app.get_webview_window(VENTANA_PANEL) {
        colocar_bajo_el_icono(app, &panel);
        ventanas::mostrar(&panel);
    }
}

/// Dónde está el icono ahora mismo, en píxeles de su pantalla.
pub fn rect_del_icono<R: Runtime>(app: &AppHandle<R>) -> Option<tauri::Rect> {
    app.tray_by_id("principal")
        .and_then(|icono| icono.rect().ok().flatten())
        .or_else(|| *app.state::<RectIcono>().0.lock().unwrap())
}

/// Centra el panel bajo el icono de la barra, sin salirse de su pantalla.
///
/// Se calcula en puntos (coordenadas lógicas), que en macOS son las mismas en todas las
/// pantallas. El icono da su posición en píxeles de *su* pantalla: con un monitor externo
/// a 1× y el portátil a 2×, el positioner mezclaba escalas y dejaba el panel fuera de la vista.
fn colocar_bajo_el_icono(app: &AppHandle, panel: &WebviewWindow) {
    let rect = *app.state::<RectIcono>().0.lock().unwrap();
    let posicion = rect.and_then(|rect| {
        let pos = rect.position.to_physical::<f64>(1.0);
        let tam = rect.size.to_physical::<f64>(1.0);
        let ancho = panel
            .outer_size()
            .ok()?
            .to_logical::<f64>(panel.scale_factor().ok()?)
            .width;
        // La pantalla del icono es aquella en la que su posición, pasada a puntos con la
        // escala de esa pantalla, cae dentro de ella.
        app.available_monitors().ok()?.into_iter().find_map(|m| {
            let escala = m.scale_factor();
            let (mx, my) = (
                m.position().x as f64 / escala,
                m.position().y as f64 / escala,
            );
            let mw = m.size().width as f64 / escala;
            let mh = m.size().height as f64 / escala;
            let (x, y) = (pos.x / escala, pos.y / escala);
            let dentro = x >= mx && x < mx + mw && y >= my && y < my + mh;
            dentro.then(|| {
                let centro = x + tam.width / escala / 2.0;
                let x =
                    (centro - ancho / 2.0).clamp(mx + MARGEN_BORDE, mx + mw - ancho - MARGEN_BORDE);
                LogicalPosition::new(x, y + tam.height / escala)
            })
        })
    });
    match posicion {
        Some(p) => {
            let _ = panel.set_position(p);
        }
        // Sin datos del icono (no debería pasar), el cálculo del positioner.
        None => {
            let _ = panel.move_window(Position::TrayBottomCenter);
        }
    }
}

/// Esc en el panel.
#[tauri::command]
pub fn cerrar_panel<R: Runtime>(app: AppHandle<R>) {
    if let Some(panel) = app.get_webview_window(VENTANA_PANEL) {
        ventanas::ocultar(&app, &panel);
    }
}

/// Último estado dibujado en el icono (estado de la app), para no redibujar si no cambia.
#[derive(Default)]
pub struct IconoActual(Mutex<Option<EstadoDelDia>>);

/// Redibuja el icono de la barra según cómo va el día (ver icono.rs).
pub fn actualizar_icono<R: Runtime>(app: &AppHandle<R>, estado: EstadoDelDia) {
    // `state()` devuelve un valor temporal: se guarda antes de bloquear su Mutex.
    let icono_actual = app.state::<IconoActual>();
    let mut actual = icono_actual.0.lock().unwrap();
    if *actual == Some(estado) {
        return;
    }
    let Some(tray) = app.tray_by_id("principal") else {
        return;
    };
    let imagen = Image::new_owned(icono::dibujar(estado), icono::LADO, icono::LADO);
    if tray.set_icon_templated(Some(imagen)).is_ok() {
        *actual = Some(estado);
    }
}

/// Fotogramas del latido y lo que dura cada uno (unos 400 ms en total).
const FOTOGRAMAS_LATIDO: u32 = 12;
const PAUSA_LATIDO: Duration = Duration::from_millis(33);

/// El icono late una vez: ha llegado la luz de lo que se acaba de capturar.
#[tauri::command]
pub fn latir_icono<R: Runtime>(app: AppHandle<R>) {
    // En su propio hilo: las pausas no pueden parar la interfaz.
    std::thread::spawn(move || {
        let Some(tray) = app.tray_by_id("principal") else {
            return;
        };
        for n in 1..=FOTOGRAMAS_LATIDO {
            // Sube deprisa y baja despacio; el último fotograma es el icono en reposo.
            let t = f64::from(n) / f64::from(FOTOGRAMAS_LATIDO);
            let latido = (std::f64::consts::PI * t.sqrt()).sin().max(0.0);
            {
                // El estado se relee cada vez, con el cerrojo puesto hasta pintarlo: si el
                // programador lo cambia a la vez, nunca se queda el dibujo antiguo.
                let icono_actual = app.state::<IconoActual>();
                let actual = icono_actual.0.lock().unwrap();
                let Some(estado) = *actual else { return };
                let rgba = icono::dibujar_latiendo(estado, latido);
                let imagen = Image::new_owned(rgba, icono::LADO, icono::LADO);
                let _ = tray.set_icon_templated(Some(imagen));
            }
            std::thread::sleep(PAUSA_LATIDO);
        }
    });
}

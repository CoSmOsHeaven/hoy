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
use crate::geometria::{self, Zona};
use crate::icono::{self, EstadoDelDia};
use crate::{tarjeta, ventanas};

pub const VENTANA_PANEL: &str = "panel";

/// Cuándo se cerró el panel por perder el foco. Al hacer clic en el icono con el
/// panel abierto, primero pierde el foco (y se cierra) y luego llega el clic: sin
/// esto, el clic lo volvería a abrir. Se guarda como estado de la app (`app.manage`).
#[derive(Default)]
pub struct CierrePorFoco(Mutex<Option<Instant>>);

/// Un clic en el icono que llegue antes de este margen se toma como "cerrar".
const MARGEN_CLIC_TRAS_CIERRE: Duration = Duration::from_millis(300);

/// El panel se cierra solo al hacer clic fuera o cambiar de app.
/// No oculta la app: el foco ya se ha ido a otra.
pub fn al_perder_foco<R: Runtime>(panel: &tauri::Window<R>) {
    let _ = panel.hide();
    *panel.state::<CierrePorFoco>().0.lock().unwrap() = Some(Instant::now());
    tarjeta::colocar(panel.app_handle());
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
    tarjeta::colocar(app);
}

/// Abre el panel bajo el icono (p. ej. al hacer clic en un aviso).
pub fn abrir_panel(app: &AppHandle) {
    if let Some(panel) = app.get_webview_window(VENTANA_PANEL) {
        colocar_bajo_el_icono(app, &panel);
        ventanas::mostrar(&panel);
        tarjeta::colocar(app);
    }
}

/// El anillo dentro de la barra de menú, en puntos: su hueco a lo ancho, y a lo alto la barra.
///
/// No vale el rectángulo del icono: con la cuenta atrás al lado se ensancha y su centro deja
/// de ser el anillo. Se pregunta cada vez, porque al ensancharse también se desplaza.
#[cfg(target_os = "macos")]
pub fn anillo<R: Runtime>(app: &AppHandle<R>) -> Option<Zona> {
    use objc2::MainThreadMarker;
    let icono = app.tray_by_id("principal")?;
    let medido = icono.with_inner_tray_icon(|icono| {
        let mtm = MainThreadMarker::new()?;
        let boton = icono.ns_status_item()?.button(mtm)?;
        let ventana = boton.window()?;
        let marco = ventana.frame();
        let imagen = boton.cell()?.imageRectForBounds(boton.bounds());
        let imagen = boton.convertRect_toView(imagen, None);
        let alto_principal = objc2_app_kit::NSScreen::screens(mtm)
            .firstObject()?
            .frame()
            .size
            .height;
        Some(Zona {
            x: marco.origin.x + imagen.origin.x,
            y: alto_principal - marco.origin.y - marco.size.height,
            ancho: imagen.size.width,
            alto: marco.size.height,
        })
    });
    medido.ok().flatten()
}

#[cfg(not(target_os = "macos"))]
pub fn anillo<R: Runtime>(_: &AppHandle<R>) -> Option<Zona> {
    None
}

/// Dónde está el panel, en puntos, si está abierto: la tarjeta de los avisos no debe taparlo.
pub fn zona_si_abierto<R: Runtime>(app: &AppHandle<R>) -> Option<Zona> {
    let panel = app.get_webview_window(VENTANA_PANEL)?;
    let escala = panel.scale_factor().ok()?;
    let pos = panel.outer_position().ok()?.to_logical::<f64>(escala);
    let tam = panel.outer_size().ok()?.to_logical::<f64>(escala);
    panel.is_visible().ok()?.then_some(Zona {
        x: pos.x,
        y: pos.y,
        ancho: tam.width,
        alto: tam.height,
    })
}

/// Centra el panel bajo el anillo de la barra, sin salirse de su pantalla. Se calcula en
/// puntos: con un monitor a 1× y el portátil a 2×, el positioner mezclaba escalas y dejaba el
/// panel fuera de la vista.
fn colocar_bajo_el_icono(app: &AppHandle, panel: &WebviewWindow) {
    let posicion = anillo(app).and_then(|anillo| {
        let pantalla = geometria::pantalla_de(anillo, &geometria::pantallas(app))?;
        let tam = panel
            .outer_size()
            .ok()?
            .to_logical::<f64>(panel.scale_factor().ok()?);
        Some(anillo.colgar(tam.width, tam.height, 0.0, pantalla))
    });
    match posicion {
        Some(p) => {
            let _ = panel.set_position(LogicalPosition::new(p.x, p.y));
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
        tarjeta::colocar(&app);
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

/// Último texto puesto junto al icono (estado de la app).
#[derive(Default)]
pub struct CuentaActual(Mutex<Option<String>>);

/// Cuenta atrás junto al icono (ver cuenta.rs). None la quita.
pub fn poner_cuenta<R: Runtime>(app: &AppHandle<R>, texto: Option<String>) {
    let cuenta = app.state::<CuentaActual>();
    let mut actual = cuenta.0.lock().unwrap();
    if *actual == texto {
        return;
    }
    let puesto = app
        .tray_by_id("principal")
        .is_some_and(|tray| tray.set_title(texto.as_deref()).is_ok());
    if puesto {
        *actual = texto;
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

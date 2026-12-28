//! Atajo global y ventana de captura.

use std::sync::Mutex;

use tauri::{AppHandle, Manager, Runtime, plugin::TauriPlugin};
use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, Shortcut, ShortcutState};

use crate::ventanas;

pub const VENTANA_CAPTURA: &str = "captura";

/// Tamaño de la captura (puntos). Deben coincidir con tauri.conf.json; con notas (Tab) crece hacia abajo.
const ANCHO: f64 = 620.0;
const ALTO: f64 = 96.0;
const ALTO_CON_NOTAS: f64 = 250.0;

/// Atajo por defecto para abrir y cerrar la captura; se cambia en Ajustes (clave "atajo").
/// ⌥Space: el más cómodo. Ojo: lo suelen coger Raycast, Alfred, ChatGPT o la terminal
/// rápida de Ghostty. Descartados: ⌘⇧N (Finder, "Nueva carpeta"), ⌃⌥Space (macOS, cambiar
/// de idioma del teclado) y ⌃Space (autocompletado en VS Code y JetBrains).
/// Formato: modificadores (Cmd, Ctrl, Alt, Shift, CmdOrCtrl) + tecla, separados por "+".
pub const ATAJO_POR_DEFECTO: &str = "Alt+Space";

/// Atajo registrado ahora mismo (estado de la app), para poder cambiarlo.
#[derive(Default)]
pub struct AtajoActual(Mutex<Option<Shortcut>>);

/// Plugin de atajos globales. El atajo se registra después, con el de las opciones.
pub fn plugin_atajos<R: Runtime>() -> TauriPlugin<R> {
    Builder::new()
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
        // Siempre se abre en su tamaño normal, aunque la última vez se abrieran las notas.
        let _ = ventana.set_size(tauri::LogicalSize::new(ANCHO, ALTO));
        let _ = ventana.center();
        ventanas::mostrar(&ventana);
    }
}

/// Registra el atajo guardado en las opciones o, si no hay o no vale, el de por defecto.
pub fn registrar_atajo<R: Runtime>(app: &AppHandle<R>, guardado: Option<String>) {
    let atajo = guardado
        .and_then(|a| a.parse::<Shortcut>().ok())
        .unwrap_or_else(|| {
            ATAJO_POR_DEFECTO
                .parse()
                .expect("ATAJO_POR_DEFECTO es válido")
        });
    match app.global_shortcut().register(atajo) {
        Ok(()) => *app.state::<AtajoActual>().0.lock().unwrap() = Some(atajo),
        Err(e) => eprintln!("[captura] no se pudo registrar el atajo {atajo}: {e}"),
    }
}

/// Cambia el atajo (desde Ajustes). Si el nuevo no se puede registrar, deja el anterior.
#[tauri::command]
pub fn cambiar_atajo<R: Runtime>(app: AppHandle<R>, atajo: String) -> Result<(), String> {
    let nuevo: Shortcut = atajo
        .parse()
        .map_err(|_| "Esa combinación no sirve como atajo.".to_owned())?;
    let estado = app.state::<AtajoActual>();
    let mut actual = estado.0.lock().unwrap();
    if *actual == Some(nuevo) {
        return Ok(());
    }
    let atajos = app.global_shortcut();
    if let Some(anterior) = *actual {
        let _ = atajos.unregister(anterior);
    }
    match atajos.register(nuevo) {
        Ok(()) => {
            *actual = Some(nuevo);
            Ok(())
        }
        Err(e) => {
            if let Some(anterior) = *actual {
                let _ = atajos.register(anterior);
            }
            eprintln!("[captura] no se pudo registrar el atajo {atajo}: {e}");
            Err("No se ha podido usar ese atajo. Puede que otra app lo tenga cogido.".to_owned())
        }
    }
}

/// ⌘N desde el panel: abre la captura (el panel se cierra solo al perder el foco).
#[tauri::command]
pub fn abrir_captura<R: Runtime>(app: AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA)
        && !ventana.is_visible().unwrap_or(false)
    {
        alternar(&app);
    }
}

/// Tab en la captura abre las notas: la ventana crece para el campo de texto.
#[tauri::command]
pub fn ajustar_captura<R: Runtime>(app: AppHandle<R>, con_notas: bool) {
    if let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA) {
        let alto = if con_notas { ALTO_CON_NOTAS } else { ALTO };
        let _ = ventana.set_size(tauri::LogicalSize::new(ANCHO, alto));
        // La sombra se calcula con la forma de la ventana: hay que rehacerla al cambiar de tamaño.
        #[cfg(target_os = "macos")]
        ventanas::redondear(&ventana);
    }
}

/// Esc en la ventana de captura.
#[tauri::command]
pub fn cerrar_captura<R: Runtime>(app: AppHandle<R>) {
    if let Some(ventana) = app.get_webview_window(VENTANA_CAPTURA) {
        ventanas::ocultar(&app, &ventana);
    }
}

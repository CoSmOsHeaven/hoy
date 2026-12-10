//! Icono de la barra de menú (bandeja del sistema) y panel "Hoy".

use tauri::{
    AppHandle, Manager, Runtime,
    image::Image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_positioner::{Position, WindowExt};

use crate::ventanas;

pub const VENTANA_PANEL: &str = "panel";

/// Crea el icono de la bandeja. Clic izquierdo: abre o cierra el panel.
/// Clic derecho: menú con "Salir" (sin Dock, es la única forma de cerrar la app).
pub fn crear(app: &AppHandle) -> tauri::Result<()> {
    let salir = MenuItem::with_id(app, "salir", "Salir de Hoy", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&salir])?;

    TrayIconBuilder::with_id("principal")
        // "Template": macOS lo tiñe según el modo claro u oscuro.
        .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
        .tooltip("Hoy")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            if event.id() == "salir" {
                app.exit(0);
            }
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
    if panel.is_visible().unwrap_or(false) {
        ventanas::ocultar(app, &panel);
    } else {
        let _ = panel.move_window(Position::TrayBottomCenter);
        let _ = panel.show();
        let _ = panel.set_focus();
    }
}

/// Esc en el panel.
#[tauri::command]
pub fn cerrar_panel<R: Runtime>(app: AppHandle<R>) {
    if let Some(panel) = app.get_webview_window(VENTANA_PANEL) {
        ventanas::ocultar(&app, &panel);
    }
}

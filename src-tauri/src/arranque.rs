//! Abrir Halo al iniciar sesión, con el plugin autostart: en macOS deja un LaunchAgent
//! (un .plist en ~/Library/LaunchAgents) que launchd lee al entrar en la sesión.
//!
//! Va activado por defecto, pero solo la primera vez: el ajuste `arranque_auto` recuerda
//! que ya se configuró, y a partir de ahí manda lo que elijas en Opciones.

use tauri::{AppHandle, Runtime};

/// Clave en settings. La escribe también Opciones (src/data/repo.ts).
#[cfg_attr(debug_assertions, allow(dead_code))]
pub const CLAVE: &str = "arranque_auto";

/// Primera vez: activa el arranque. Solo en la app instalada: en desarrollo
/// (`debug_assertions`) registraría el binario de pruebas.
pub fn por_defecto<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(not(debug_assertions))]
    if crate::basedatos::leer_ajuste(app, CLAVE).is_none() {
        use tauri_plugin_autostart::ManagerExt;
        if app.autolaunch().enable().is_ok() {
            crate::basedatos::escribir_ajuste(app, CLAVE, "1");
        }
    }
    #[cfg(debug_assertions)]
    let _ = app;
}

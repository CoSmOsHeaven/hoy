mod avisos;
mod bandeja;
mod basedatos;
mod captura;
mod programador;
mod ventanas;

use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_positioner::init())
        .plugin(basedatos::plugin_sql())
        .plugin(captura::plugin_atajos())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            captura::cerrar_captura,
            bandeja::cerrar_panel
        ])
        .setup(|app| {
            // Sin icono en el Dock ni menú de app: vivimos solo en la barra de menú.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            app.manage(bandeja::CierrePorFoco::default());
            bandeja::crear(app.handle())?;
            avisos::registrar(app.handle())?;
            programador::arrancar(app.handle())?;

            // Esquinas redondeadas de verdad (ver ventanas::redondear).
            #[cfg(target_os = "macos")]
            for ventana in app.webview_windows().values() {
                ventanas::redondear(ventana);
            }
            Ok(())
        })
        .on_window_event(|ventana, evento| {
            // Panel y captura se cierran solos al perder el foco (clic fuera, cambio de app…).
            if matches!(evento, WindowEvent::Focused(false)) {
                match ventana.label() {
                    captura::VENTANA_CAPTURA => {
                        let _ = ventana.hide();
                    }
                    bandeja::VENTANA_PANEL => bandeja::al_perder_foco(ventana),
                    _ => {}
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar la app");
}

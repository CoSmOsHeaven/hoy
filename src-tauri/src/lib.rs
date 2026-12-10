mod bandeja;
mod basedatos;
mod captura;
mod ventanas;

use tauri::WindowEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_positioner::init())
        .plugin(basedatos::plugin_sql())
        .plugin(captura::plugin_atajos())
        .invoke_handler(tauri::generate_handler![
            captura::cerrar_captura,
            bandeja::cerrar_panel
        ])
        .setup(|app| {
            // Sin icono en el Dock ni menú de app: vivimos solo en la barra de menú.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            bandeja::crear(app.handle())?;
            Ok(())
        })
        .on_window_event(|ventana, evento| {
            // La captura se cierra sola al perder el foco (clic fuera, cambio de app…).
            if ventana.label() == captura::VENTANA_CAPTURA
                && matches!(evento, WindowEvent::Focused(false))
            {
                let _ = ventana.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar la app");
}

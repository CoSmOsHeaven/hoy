mod bandeja;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_positioner::init())
        .setup(|app| {
            // Sin icono en el Dock ni menú de app: vivimos solo en la barra de menú.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            bandeja::crear(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar la app");
}

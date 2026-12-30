mod actualizaciones;
mod arranque;
mod avisos;
mod bandeja;
mod basedatos;
mod captura;
mod cuenta;
mod geometria;
mod icono;
mod opciones;
mod programador;
mod tarjeta;
mod ventanas;
mod vuelo;

use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_positioner::init())
        .plugin(basedatos::plugin_sql())
        .plugin(captura::plugin_atajos())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .app_name("Halo")
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            captura::cerrar_captura,
            captura::ajustar_captura,
            captura::abrir_captura,
            captura::cambiar_atajo,
            opciones::abrir_opciones,
            opciones::cerrar_opciones,
            opciones::probar_aviso,
            ventanas::toque_haptico,
            bandeja::cerrar_panel,
            bandeja::latir_icono,
            vuelo::volar_al_icono,
            vuelo::terminar_vuelo,
            tarjeta::tarjeta_actual,
            tarjeta::tarjeta_forma,
            tarjeta::responder_aviso
        ])
        .setup(|app| {
            // Sin icono en el Dock ni menú de app: vivimos solo en la barra de menú.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            app.manage(bandeja::CierrePorFoco::default());
            app.manage(bandeja::IconoActual::default());
            app.manage(bandeja::CuentaActual::default());
            app.manage(tarjeta::Tarjeta::default());
            app.manage(captura::AtajoActual::default());
            captura::registrar_atajo(app.handle(), basedatos::leer_ajuste(app.handle(), "atajo"));
            bandeja::crear(app.handle())?;
            avisos::registrar(app.handle())?;
            programador::arrancar(app.handle())?;
            arranque::por_defecto(app.handle());
            actualizaciones::arrancar(app.handle());

            // Esquinas redondeadas de verdad y visibles sobre las apps a pantalla completa.
            // Ni el vuelo ni la isla del aviso: se dibujan solos (se les recortarían las puntas)
            // y eligen sus escritorios en su `preparar`.
            #[cfg(target_os = "macos")]
            for (nombre, ventana) in app.webview_windows() {
                if ![vuelo::VENTANA_VUELO, tarjeta::VENTANA_AVISO].contains(&nombre.as_str()) {
                    ventanas::redondear(&ventana);
                    ventanas::seguir_al_escritorio(&ventana, nombre != opciones::VENTANA_OPCIONES);
                }
            }
            vuelo::preparar(app.handle());
            tarjeta::preparar(app.handle());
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
            // El botón rojo de Ajustes la oculta en vez de destruirla.
            if let WindowEvent::CloseRequested { api, .. } = evento
                && ventana.label() == opciones::VENTANA_OPCIONES
            {
                api.prevent_close();
                opciones::cerrar(ventana.app_handle());
            }
        })
        .run(tauri::generate_context!())
        .expect("error al arrancar la app");
}

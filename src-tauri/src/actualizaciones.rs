//! Actualizaciones con el plugin updater.
//!
//! Cada versión se publica en GitHub Releases (scripts/publicar.sh) con un `latest.json`
//! que dice cuál es la última y dónde está. La app lo consulta al rato de arrancar y cada
//! pocas horas; si hay una nueva, avisa y la entrada del menú pasa a "Instalar Halo X".
//! Lo descargado se comprueba con la clave pública de tauri.conf.json: solo se instala
//! lo que esté firmado con la clave privada (~/.tauri/halo.key, fuera del repo).

use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Manager, Wry, menu::MenuItem};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_updater::{Update, UpdaterExt};

/// Primera consulta tras arrancar (sin prisa: que la app termine de abrirse) y luego cada tanto.
const PRIMERA_CONSULTA: Duration = Duration::from_secs(20);
const CADA: Duration = Duration::from_secs(6 * 60 * 60);

pub const ID_MENU: &str = "actualizar";
pub const TEXTO_BUSCAR: &str = "Buscar actualizaciones…";

/// Estado: la entrada del menú (para cambiar su texto) y la versión encontrada, si hay.
pub struct Actualizaciones {
    item: MenuItem<Wry>,
    pendiente: Mutex<Option<Update>>,
    /// Última versión de la que ya se avisó, para no repetir el aviso cada 6 horas.
    avisada: Mutex<Option<String>>,
}

impl Actualizaciones {
    pub fn new(item: MenuItem<Wry>) -> Self {
        Self {
            item,
            pendiente: Mutex::new(None),
            avisada: Mutex::new(None),
        }
    }
}

/// Consultas automáticas. En desarrollo no: no hay .app que sustituir.
pub fn arrancar(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(PRIMERA_CONSULTA).await;
        loop {
            buscar(&app, false).await;
            tokio::time::sleep(CADA).await;
        }
    });
}

/// La entrada del menú: si ya hay una versión encontrada, la instala; si no, busca.
pub fn al_pulsar(app: &AppHandle) {
    let pendiente = app
        .state::<Actualizaciones>()
        .pendiente
        .lock()
        .unwrap()
        .clone();
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        match pendiente {
            Some(update) => instalar(&app, update).await,
            None => buscar(&app, true).await,
        }
    });
}

/// Consulta el `latest.json`. A mano (`manual`), también avisa si no hay nada o si falla.
async fn buscar(app: &AppHandle, manual: bool) {
    let resultado = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(e) => Err(e),
    };
    let estado = app.state::<Actualizaciones>();
    match resultado {
        Ok(Some(update)) => {
            let version = update.version.clone();
            let _ = estado
                .item
                .set_text(format!("Instalar Halo {version} y reiniciar"));
            *estado.pendiente.lock().unwrap() = Some(update);
            let ya_avisada = estado.avisada.lock().unwrap().replace(version.clone());
            if manual || ya_avisada.as_deref() != Some(&version) {
                avisar(
                    app,
                    &format!("Halo {version} está disponible"),
                    "Instálala desde el menú del icono (clic derecho).",
                );
            }
        }
        Ok(None) if manual => {
            let actual = app.package_info().version.to_string();
            avisar(
                app,
                "Halo está al día",
                &format!("Tienes la última versión, la {actual}."),
            );
        }
        Ok(None) => {}
        Err(e) if manual => avisar(app, "No se pudo buscar actualizaciones", &e.to_string()),
        Err(e) => eprintln!("[actualizaciones] {e}"),
    }
}

/// Descarga, comprueba la firma, sustituye la app y la reinicia.
async fn instalar(app: &AppHandle, update: Update) {
    if cfg!(debug_assertions) {
        avisar(
            app,
            "Solo en la app instalada",
            "En desarrollo no hay .app que sustituir.",
        );
        return;
    }
    let estado = app.state::<Actualizaciones>();
    let _ = estado
        .item
        .set_text(format!("Instalando Halo {}…", update.version));
    let _ = estado.item.set_enabled(false);
    match update.download_and_install(|_, _| {}, || {}).await {
        // En macOS hay que relanzar a mano para abrir la versión nueva.
        Ok(()) => app.restart(),
        Err(e) => {
            let _ = estado
                .item
                .set_text(format!("Instalar Halo {} y reiniciar", update.version));
            let _ = estado.item.set_enabled(true);
            avisar(app, "No se pudo instalar la actualización", &e.to_string());
        }
    }
}

fn avisar(app: &AppHandle, titulo: &str, cuerpo: &str) {
    let _ = app
        .notification()
        .builder()
        .title(titulo)
        .body(cuerpo)
        .show();
}

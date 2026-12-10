//! SQLite: plugin SQL y migraciones numeradas.
//!
//! La base de datos vive en la carpeta de configuración de la app
//! (~/Library/Application Support/<identifier>/hoy.db). Se abre al arrancar
//! gracias a `plugins.sql.preload` en tauri.conf.json, y en ese momento se
//! aplican las migraciones pendientes (sqlx las apunta en `_sqlx_migrations`).

use std::path::PathBuf;

use sqlx::{ConnectOptions, sqlite::SqliteConnectOptions};
use tauri::{AppHandle, Manager, Runtime, plugin::TauriPlugin};
use tauri_plugin_sql::{Migration, MigrationKind, PluginConfig};

/// Debe coincidir con `plugins.sql.preload` y con src/data/repo.ts.
pub const URL_BD: &str = "sqlite:hoy.db";

fn migraciones() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "inicial: items y settings",
            sql: include_str!("../migrations/001_inicial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "booleanos como 0/1",
            sql: include_str!("../migrations/002_booleanos_0_1.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "avisos lanzados",
            sql: include_str!("../migrations/003_avisos_lanzados.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

pub fn plugin_sql<R: Runtime>() -> TauriPlugin<R, Option<PluginConfig>> {
    tauri_plugin_sql::Builder::default()
        .add_migrations(URL_BD, migraciones())
        .build()
}

/// Ruta del fichero: el plugin SQL lo guarda en la carpeta de configuración de la app.
pub fn ruta<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    Ok(app.path().app_config_dir()?.join("hoy.db"))
}

/// Lee un valor de la tabla settings al arrancar (bloquea: solo para el setup).
pub fn leer_ajuste<R: Runtime>(app: &AppHandle<R>, clave: &str) -> Option<String> {
    let ruta = ruta(app).ok()?;
    tauri::async_runtime::block_on(async {
        let mut conexion = SqliteConnectOptions::new()
            .filename(&ruta)
            .read_only(true)
            .connect()
            .await
            .ok()?;
        sqlx::query_scalar("SELECT value FROM settings WHERE key = $1")
            .bind(clave)
            .fetch_optional(&mut conexion)
            .await
            .ok()?
    })
}

//! SQLite: plugin SQL y migraciones numeradas.
//!
//! La base de datos vive en la carpeta de configuración de la app
//! (~/Library/Application Support/<identifier>/hoy.db). Se abre al arrancar
//! gracias a `plugins.sql.preload` en tauri.conf.json, y en ese momento se
//! aplican las migraciones pendientes (sqlx las apunta en `_sqlx_migrations`).

use tauri::{plugin::TauriPlugin, Runtime};
use tauri_plugin_sql::{Migration, MigrationKind, PluginConfig};

/// Debe coincidir con `plugins.sql.preload` y con src/data/repo.ts.
pub const URL_BD: &str = "sqlite:hoy.db";

fn migraciones() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "inicial: items y settings",
        sql: include_str!("../migrations/001_inicial.sql"),
        kind: MigrationKind::Up,
    }]
}

pub fn plugin_sql<R: Runtime>() -> TauriPlugin<R, Option<PluginConfig>> {
    tauri_plugin_sql::Builder::default()
        .add_migrations(URL_BD, migraciones())
        .build()
}

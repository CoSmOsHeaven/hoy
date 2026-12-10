//! Programador de avisos.
//!
//! Lee los pendientes de la base de datos local (regla 8: los avisos se recalculan
//! siempre desde ella), calcula el próximo aviso de cada uno, lanza los que tocan y
//! apunta en `avisos_lanzados` cuándo avisó. Luego duerme hasta el siguiente aviso,
//! como mucho 30 s, o hasta que cambien los datos.

use std::error::Error;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, NaiveTime, SecondsFormat, TimeZone, Utc};
use sqlx::Row;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};
use tauri::{AppHandle, Listener, Manager, Runtime};
use tokio::sync::Notify;

/// Hora a la que avisa algo con fecha pero sin hora. En H4 vendrá de `settings`.
const HORA_SIN_HORA: (u32, u32) = (9, 0);

/// Lo máximo que duerme entre revisiones. En macOS el reloj de los temporizadores se
/// para mientras el Mac duerme: con esperas cortas, al despertar se pone al día solo.
const REVISION_MAXIMA: Duration = Duration::from_secs(30);

/// Evento que emite el repo (src/data/repo.ts) tras cualquier escritura.
const EVENTO_CAMBIOS: &str = "items-cambiados";

// ───────── Lógica pura (con tests) ─────────

/// Próximo aviso: `snoozed_until` si se pospuso; si no, `due_at`; y si no tiene hora,
/// ese día (en la zona `tz`) a la hora por defecto.
pub(crate) fn proximo_aviso<Tz: TimeZone>(
    due_at: DateTime<Utc>,
    has_time: bool,
    snoozed_until: Option<DateTime<Utc>>,
    tz: &Tz,
    hora_sin_hora: NaiveTime,
) -> Option<DateTime<Utc>> {
    if let Some(pospuesto) = snoozed_until {
        return Some(pospuesto);
    }
    if has_time {
        return Some(due_at);
    }
    let dia = due_at.with_timezone(tz).date_naive();
    tz.from_local_datetime(&dia.and_time(hora_sin_hora))
        .earliest()
        .map(|d| d.with_timezone(&Utc))
}

/// Se avisa si el aviso ya llegó, es de hoy (en `tz`) y no se avisó desde entonces.
/// Lo de días anteriores no: ya sale como atrasado en Hoy.
pub(crate) fn debe_avisar<Tz: TimeZone>(
    proximo: DateTime<Utc>,
    notified_at: Option<DateTime<Utc>>,
    ahora: DateTime<Utc>,
    tz: &Tz,
) -> bool {
    let hoy = ahora.with_timezone(tz).date_naive();
    let inicio_de_hoy = tz
        .from_local_datetime(&hoy.and_time(NaiveTime::MIN))
        .earliest()
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or(ahora);
    proximo <= ahora && proximo >= inicio_de_hoy && notified_at.is_none_or(|n| n < proximo)
}

// ───────── Bucle ─────────

/// Arranca el programador en segundo plano.
pub fn arrancar<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn Error>> {
    // La misma base de datos que abre el plugin SQL (en la carpeta de configuración).
    let ruta = app.path().app_config_dir()?.join("hoy.db");

    // Cuando el repo avisa de un cambio, se recalcula al momento.
    let despertar = Arc::new(Notify::new());
    let aviso_de_cambio = despertar.clone();
    app.listen(EVENTO_CAMBIOS, move |_| aviso_de_cambio.notify_one());

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let opciones = SqliteConnectOptions::new()
            .filename(&ruta)
            .busy_timeout(Duration::from_secs(5));
        let bd = match SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(opciones)
            .await
        {
            Ok(bd) => bd,
            Err(e) => {
                eprintln!("[programador] no se pudo abrir {}: {e}", ruta.display());
                return;
            }
        };
        loop {
            let espera = revisar(&app, &bd).await.unwrap_or_else(|e| {
                eprintln!("[programador] error al revisar: {e}");
                REVISION_MAXIMA
            });
            tokio::select! {
                _ = tokio::time::sleep(espera) => {}
                _ = despertar.notified() => {}
            }
        }
    });
    Ok(())
}

/// Lanza los avisos que tocan y devuelve cuánto esperar hasta la siguiente revisión.
async fn revisar<R: Runtime>(app: &AppHandle<R>, bd: &SqlitePool) -> Result<Duration, sqlx::Error> {
    let filas = sqlx::query(
        "SELECT i.id, i.title, i.due_at, i.has_time, i.important, i.snoozed_until, a.notified_at
         FROM items i LEFT JOIN avisos_lanzados a ON a.item_id = i.id
         WHERE i.deleted_at IS NULL AND i.completed_at IS NULL AND i.due_at IS NOT NULL",
    )
    .fetch_all(bd)
    .await?;

    let ahora = Utc::now();
    let tz = chrono::Local;
    let hora = NaiveTime::from_hms_opt(HORA_SIN_HORA.0, HORA_SIN_HORA.1, 0).expect("hora válida");
    let mut siguiente: Option<DateTime<Utc>> = None;

    for fila in filas {
        let id: String = fila.try_get("id")?;
        let Some(due_at) = fecha(fila.try_get("due_at")?) else {
            continue;
        };
        let has_time: bool = fila.try_get("has_time")?;
        let snoozed_until = fecha(fila.try_get("snoozed_until")?);
        let notified_at = fecha(fila.try_get("notified_at")?);
        let Some(proximo) = proximo_aviso(due_at, has_time, snoozed_until, &tz, hora) else {
            continue;
        };

        if debe_avisar(proximo, notified_at, ahora, &tz) {
            let title: String = fila.try_get("title")?;
            let important: bool = fila.try_get("important")?;
            lanzar(app, &id, &title, has_time.then_some(due_at), important);
            sqlx::query(
                "INSERT INTO avisos_lanzados (item_id, notified_at) VALUES ($1, $2)
                 ON CONFLICT (item_id) DO UPDATE SET notified_at = excluded.notified_at",
            )
            .bind(&id)
            .bind(ahora.to_rfc3339_opts(SecondsFormat::Millis, true))
            .execute(bd)
            .await?;
        } else if proximo > ahora {
            siguiente = Some(siguiente.map_or(proximo, |s| s.min(proximo)));
        }
    }

    let espera = siguiente
        .and_then(|s| (s - ahora).to_std().ok())
        .unwrap_or(REVISION_MAXIMA);
    Ok(espera.min(REVISION_MAXIMA))
}

/// Texto ISO 8601 de la base de datos → fecha UTC.
fn fecha(texto: Option<String>) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(texto?.as_str())
        .ok()
        .map(|d| d.with_timezone(&Utc))
}

fn lanzar<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    title: &str,
    hora: Option<DateTime<Utc>>,
    important: bool,
) {
    let cuando = match hora {
        Some(h) => format!("Hoy, {}", h.with_timezone(&chrono::Local).format("%H:%M")),
        None => "Hoy".to_owned(),
    };
    let cuerpo = if important {
        format!("Importante · {cuando}")
    } else {
        cuando
    };
    crate::avisos::lanzar(app, id, title, &cuerpo);
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::FixedOffset;

    // Madrid en invierno (UTC+1). Jueves 10 dic 2026.
    fn madrid() -> FixedOffset {
        FixedOffset::east_opt(3600).unwrap()
    }
    fn utc(texto: &str) -> DateTime<Utc> {
        DateTime::parse_from_rfc3339(texto)
            .unwrap()
            .with_timezone(&Utc)
    }
    fn nueve() -> NaiveTime {
        NaiveTime::from_hms_opt(9, 0, 0).unwrap()
    }

    #[test]
    fn con_hora_avisa_a_su_hora() {
        let due = utc("2026-12-10T09:30:00Z");
        assert_eq!(
            proximo_aviso(due, true, None, &madrid(), nueve()),
            Some(due)
        );
    }

    #[test]
    fn sin_hora_avisa_a_la_hora_por_defecto_de_su_dia() {
        // Medianoche del 11 en Madrid = 23:00 UTC del 10 → aviso el 11 a las 9:00 de Madrid.
        let due = utc("2026-12-10T23:00:00Z");
        assert_eq!(
            proximo_aviso(due, false, None, &madrid(), nueve()),
            Some(utc("2026-12-11T08:00:00Z"))
        );
    }

    #[test]
    fn pospuesto_manda_sobre_la_fecha() {
        let due = utc("2026-12-10T09:30:00Z");
        let pospuesto = utc("2026-12-10T09:40:00Z");
        assert_eq!(
            proximo_aviso(due, true, Some(pospuesto), &madrid(), nueve()),
            Some(pospuesto)
        );
    }

    #[test]
    fn avisa_lo_que_ya_toca_y_no_se_avisó() {
        let ahora = utc("2026-12-10T11:00:00Z");
        assert!(debe_avisar(
            utc("2026-12-10T10:59:00Z"),
            None,
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn no_avisa_lo_futuro() {
        let ahora = utc("2026-12-10T11:00:00Z");
        assert!(!debe_avisar(
            utc("2026-12-10T11:01:00Z"),
            None,
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn no_repite_lo_ya_avisado() {
        let ahora = utc("2026-12-10T11:00:00Z");
        let proximo = utc("2026-12-10T10:00:00Z");
        assert!(!debe_avisar(
            proximo,
            Some(utc("2026-12-10T10:00:05Z")),
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn vuelve_a_avisar_si_se_pospuso_después_del_último_aviso() {
        let ahora = utc("2026-12-10T11:00:00Z");
        let pospuesto = utc("2026-12-10T10:50:00Z");
        assert!(debe_avisar(
            pospuesto,
            Some(utc("2026-12-10T10:40:00Z")),
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn no_avisa_lo_de_días_anteriores() {
        // 23:30 del 9 en Madrid: ya es ayer.
        let ahora = utc("2026-12-10T11:00:00Z");
        assert!(!debe_avisar(
            utc("2026-12-09T22:30:00Z"),
            None,
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn lo_de_esta_madrugada_es_de_hoy() {
        // 00:30 del 10 en Madrid = 23:30 UTC del 9.
        let ahora = utc("2026-12-10T11:00:00Z");
        assert!(debe_avisar(
            utc("2026-12-09T23:30:00Z"),
            None,
            ahora,
            &madrid()
        ));
    }
}

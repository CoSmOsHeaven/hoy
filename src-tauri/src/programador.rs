//! Programador de avisos.
//!
//! Lee los pendientes de la base de datos local (regla 8: los avisos se recalculan
//! siempre desde ella), calcula el próximo aviso de cada uno, lanza los que tocan y
//! apunta en `avisos_lanzados` cuándo avisó. Los insistentes vuelven a avisar cada N
//! minutos hasta que actúes. Luego duerme hasta el siguiente aviso, como mucho 30 s, o
//! hasta que cambien los datos o las opciones.

use std::collections::HashMap;
use std::error::Error;
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, NaiveTime, SecondsFormat, TimeDelta, TimeZone, Utc};
use sqlx::Row;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};
use tauri::{AppHandle, Listener, Runtime};
use tokio::sync::Notify;

use crate::cuenta::{Cuenta, cuenta_atras};
use crate::tarjeta::{self, Aviso};

/// Opciones que usa el programador. Vienen de la tabla settings (las guarda la pantalla
/// de Opciones con las claves de src/core/opciones.ts); si faltan, los valores por defecto.
#[derive(Debug, PartialEq)]
pub(crate) struct Ajustes {
    /// Hora a la que avisa algo con fecha pero sin hora.
    hora_sin_hora: NaiveTime,
    /// Cada cuánto vuelve a avisar un elemento insistente.
    insistencia: TimeDelta,
    /// Los avisos salen en la tarjeta de Halo; si no, como notificaciones de macOS.
    avisos_de_halo: bool,
    /// "Dentista · 12 min" junto al icono.
    cuenta_atras: bool,
}

impl Default for Ajustes {
    fn default() -> Self {
        Ajustes {
            hora_sin_hora: NaiveTime::from_hms_opt(9, 0, 0).expect("hora válida"),
            insistencia: TimeDelta::minutes(5),
            avisos_de_halo: true,
            cuenta_atras: true,
        }
    }
}

/// Lo máximo que duerme entre revisiones. En macOS el reloj de los temporizadores se
/// para mientras el Mac duerme: con esperas cortas, al despertar se pone al día solo.
const REVISION_MAXIMA: Duration = Duration::from_secs(30);

/// Lo que tarda la barra de menú en recolocarse al cambiar el ancho del icono.
const ASENTAR_BARRA: Duration = Duration::from_millis(150);

/// Eventos que emite el repo (src/data/repo.ts) tras escribir.
const EVENTO_CAMBIOS: &str = "items-cambiados";
const EVENTO_OPCIONES: &str = "opciones-cambiadas";

// ───────── Lógica pura (con tests) ─────────

/// Filas (clave, valor) de settings → Ajustes. Lo que falte o no valga, por defecto.
pub(crate) fn ajustes_desde(filas: &[(String, String)]) -> Ajustes {
    let mut ajustes = Ajustes::default();
    for (clave, valor) in filas {
        match clave.as_str() {
            "hora_sin_hora" => {
                if let Ok(hora) = NaiveTime::parse_from_str(valor.trim(), "%H:%M") {
                    ajustes.hora_sin_hora = hora;
                }
            }
            "insistencia_min" => {
                if let Ok(min) = valor.trim().parse::<i64>()
                    && min >= 1
                {
                    ajustes.insistencia = TimeDelta::minutes(min);
                }
            }
            "cuenta_atras" => ajustes.cuenta_atras = valor.trim() != "0",
            "avisos" => ajustes.avisos_de_halo = valor.trim() != "macos",
            _ => {}
        }
    }
    ajustes
}

/// Cuándo avisa si no se pospone: a su hora o, si no tiene, ese día (en la zona `tz`) a la
/// hora por defecto.
pub(crate) fn hora_del_aviso<Tz: TimeZone>(
    due_at: DateTime<Utc>,
    has_time: bool,
    tz: &Tz,
    hora_sin_hora: NaiveTime,
) -> Option<DateTime<Utc>> {
    if has_time {
        return Some(due_at);
    }
    let dia = due_at.with_timezone(tz).date_naive();
    tz.from_local_datetime(&dia.and_time(hora_sin_hora))
        .earliest()
        .map(|d| d.with_timezone(&Utc))
}

/// Lo que no tiene hora y se apunta (o se mueve) cuando su hora por defecto ya pasó no avisa:
/// lo acabas de escribir, y un aviso inmediato sobra. Lo pospuesto y lo insistente sí avisan.
pub(crate) fn llega_tarde(
    proximo: DateTime<Utc>,
    has_time: bool,
    pospuesto: bool,
    insistente: bool,
    cambiado: Option<DateTime<Utc>>,
) -> bool {
    !has_time && !pospuesto && !insistente && cambiado.is_some_and(|c| c >= proximo)
}

/// Un momento en el que hay que avisar.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Momento {
    cuando: DateTime<Utc>,
    /// Es anterior a su hora (preaviso, o pospuesto hasta antes de ella). No insiste.
    previo: bool,
}

/// Los momentos en los que avisa algo, en orden. El que toca es el último que ya ha llegado.
///
/// Lo que tiene hora puede avisar dos veces: antes (`preaviso`, en minutos) y a su hora.
/// Posponer mueve el aviso que toque: si se queda antes de su hora, el de la hora sigue ahí.
/// `cambiado`: si el preaviso ya había pasado al apuntarlo o moverlo, solo avisa a su hora.
pub(crate) fn momentos(
    hora: DateTime<Utc>,
    has_time: bool,
    pospuesto: Option<DateTime<Utc>>,
    preaviso: Option<TimeDelta>,
    cambiado: Option<DateTime<Utc>>,
    notified_at: Option<DateTime<Utc>>,
) -> Vec<Momento> {
    let previo = if pospuesto.is_some() {
        pospuesto.filter(|p| has_time && *p < hora)
    } else {
        preaviso.filter(|_| has_time).map(|p| hora - p).filter(|p| {
            let avisado = notified_at.is_some_and(|n| n >= *p);
            avisado || cambiado.is_none_or(|c| c < *p)
        })
    };
    let ultimo = if previo.is_none() {
        pospuesto.unwrap_or(hora)
    } else {
        hora
    };
    previo
        .map(|cuando| Momento {
            cuando,
            previo: true,
        })
        .into_iter()
        .chain([Momento {
            cuando: ultimo,
            previo: false,
        }])
        .collect()
}

/// Se avisa si el aviso ya llegó, es de hoy (en `tz`) y no se avisó desde entonces.
/// Lo de días anteriores no: ya sale como atrasado en Hoy.
/// Si es insistente (`insistencia` con valor), además vuelve a avisar cuando ha pasado ese
/// tiempo desde el último aviso, sea del día que sea: repite hasta que actúes.
pub(crate) fn debe_avisar<Tz: TimeZone>(
    proximo: DateTime<Utc>,
    notified_at: Option<DateTime<Utc>>,
    insistencia: Option<TimeDelta>,
    ahora: DateTime<Utc>,
    tz: &Tz,
) -> bool {
    if proximo > ahora {
        return false;
    }
    if let (Some(cada), Some(ultimo)) = (insistencia, notified_at)
        && ahora - ultimo >= cada
    {
        return true;
    }
    let (inicio_de_hoy, _) = limites_de_hoy(ahora, tz);
    proximo <= ahora && proximo >= inicio_de_hoy && notified_at.is_none_or(|n| n < proximo)
}

// ───────── Bucle ─────────

/// Arranca el programador en segundo plano.
pub fn arrancar<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn Error>> {
    // La misma base de datos que abre el plugin SQL (en la carpeta de configuración).
    let ruta = crate::basedatos::ruta(app)?;

    // Cuando el repo avisa de un cambio (en elementos u opciones), se recalcula al momento.
    let despertar = Arc::new(Notify::new());
    for evento in [EVENTO_CAMBIOS, EVENTO_OPCIONES] {
        let aviso_de_cambio = despertar.clone();
        app.listen(evento, move |_| aviso_de_cambio.notify_one());
    }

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
    let ajustes: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM settings")
        .fetch_all(bd)
        .await?;
    let ajustes = ajustes_desde(&ajustes);

    let filas = sqlx::query(
        "SELECT i.id, i.title, i.due_at, i.has_time, i.important, i.insistent,
                i.snoozed_until, i.updated_at, i.remind_before_min, a.notified_at
         FROM items i LEFT JOIN avisos_lanzados a ON a.item_id = i.id
         WHERE i.deleted_at IS NULL AND i.completed_at IS NULL AND i.due_at IS NOT NULL",
    )
    .fetch_all(bd)
    .await?;

    let ahora = Utc::now();
    let tz = chrono::Local;
    let mut siguiente: Option<DateTime<Utc>> = None;
    // El aviso que toca ahora de cada elemento, y los que hay que lanzar en esta pasada.
    let mut vigentes: HashMap<String, Aviso> = HashMap::new();
    let mut nuevos: Vec<Aviso> = Vec::new();
    // Lo que tiene hora y está por llegar, para la cuenta atrás.
    let mut con_hora: Vec<(DateTime<Utc>, String)> = Vec::new();

    for fila in filas {
        let id: String = fila.try_get("id")?;
        let Some(due_at) = fecha(fila.try_get("due_at")?) else {
            continue;
        };
        let has_time: bool = fila.try_get("has_time")?;
        let snoozed_until = fecha(fila.try_get("snoozed_until")?);
        let notified_at = fecha(fila.try_get("notified_at")?);
        let insistent: bool = fila.try_get("insistent")?;
        let preaviso: Option<i64> = fila.try_get("remind_before_min")?;
        let cambiado = fecha(fila.try_get("updated_at")?);
        let Some(hora) = hora_del_aviso(due_at, has_time, &tz, ajustes.hora_sin_hora) else {
            continue;
        };
        if llega_tarde(hora, has_time, snoozed_until.is_some(), insistent, cambiado) {
            continue;
        }
        let momentos = momentos(
            hora,
            has_time,
            snoozed_until,
            preaviso.map(TimeDelta::minutes),
            cambiado,
            notified_at,
        );

        if let Some(ultimo) = momentos.last().filter(|m| has_time && m.cuando > ahora) {
            con_hora.push((ultimo.cuando, fila.try_get("title")?));
        }
        let por_llegar = momentos.iter().find(|m| m.cuando > ahora);
        siguiente = antes(siguiente, por_llegar.map(|m| m.cuando));

        let Some(toca) = momentos.iter().rfind(|m| m.cuando <= ahora) else {
            continue;
        };
        let insistencia = (insistent && !toca.previo).then_some(ajustes.insistencia);
        let aviso = Aviso {
            item_id: id.clone(),
            titulo: fila.try_get("title")?,
            cuando: if toca.previo {
                describir_previo(due_at, ahora, &tz)
            } else {
                describir(due_at, has_time, ahora, &tz)
            },
            importante: fila.try_get("important")?,
            insistente: insistencia.is_some(),
            momento: toca.cuando,
        };
        vigentes.insert(id, aviso.clone());
        let mut ultimo_aviso = notified_at;
        if debe_avisar(toca.cuando, notified_at, insistencia, ahora, &tz) {
            nuevos.push(aviso);
            ultimo_aviso = Some(ahora);
        }
        // Si insiste, hay que volver cuando toque repetir.
        let repite = insistencia
            .zip(ultimo_aviso)
            .map(|(cada, ultimo)| ultimo + cada);
        siguiente = antes(siguiente, repite.filter(|c| *c > ahora));
    }

    let cuenta = if ajustes.cuenta_atras {
        let (_, fin_de_hoy) = limites_de_hoy(ahora, &tz);
        cuenta_atras(
            con_hora
                .iter()
                .map(|(hora, titulo)| (*hora, titulo.as_str())),
            ahora,
            fin_de_hoy,
        )
    } else {
        Cuenta::default()
    };
    if crate::bandeja::poner_cuenta(app, cuenta.texto) {
        // macOS recoloca el icono un poco después: la tarjeta tiene que salir ya en su sitio.
        tokio::time::sleep(ASENTAR_BARRA).await;
        tarjeta::colocar(app);
    }
    siguiente = antes(siguiente, cuenta.cambia);

    // Primero se va lo que ya no toca (hecho, movido, pospuesto) y luego entra lo nuevo.
    tarjeta::conciliar(app, &vigentes);
    nuevos.sort_by_key(|a| a.momento);
    for aviso in nuevos {
        sqlx::query(
            "INSERT INTO avisos_lanzados (item_id, notified_at) VALUES ($1, $2)
             ON CONFLICT (item_id) DO UPDATE SET notified_at = excluded.notified_at",
        )
        .bind(&aviso.item_id)
        .bind(ahora.to_rfc3339_opts(SecondsFormat::Millis, true))
        .execute(bd)
        .await?;
        if ajustes.avisos_de_halo {
            tarjeta::lanzar(app, aviso);
        } else {
            crate::avisos::lanzar(app, &aviso.item_id, &aviso.titulo, &cuerpo(&aviso));
        }
    }

    let espera = siguiente
        .and_then(|s| (s - ahora).to_std().ok())
        .unwrap_or(REVISION_MAXIMA);
    // El icono de la barra cuenta cómo va el día.
    let estado = contar_el_dia(bd, ahora, &tz).await?;
    crate::bandeja::actualizar_icono(app, estado);

    Ok(espera.min(REVISION_MAXIMA))
}

/// Las dos medianoches de hoy, la primera incluida.
fn limites_de_hoy<Tz: TimeZone>(ahora: DateTime<Utc>, tz: &Tz) -> (DateTime<Utc>, DateTime<Utc>) {
    let hoy = ahora.with_timezone(tz).date_naive();
    let medianoche = |dia: chrono::NaiveDate| {
        tz.from_local_datetime(&dia.and_time(NaiveTime::MIN))
            .earliest()
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or(ahora)
    };
    (medianoche(hoy), medianoche(hoy.succ_opt().unwrap_or(hoy)))
}

/// Lo de hoy (con fecha hasta el final de hoy): cuánto está hecho y si hay atrasadas.
async fn contar_el_dia<Tz: TimeZone>(
    bd: &SqlitePool,
    ahora: DateTime<Utc>,
    tz: &Tz,
) -> Result<crate::icono::EstadoDelDia, sqlx::Error> {
    let (inicio, fin) = limites_de_hoy(ahora, tz);

    // Los ISO 8601 en UTC con el mismo formato se ordenan bien como texto.
    let filas: Vec<(String, Option<String>)> = sqlx::query_as(
        "SELECT due_at, completed_at FROM items
         WHERE deleted_at IS NULL AND due_at IS NOT NULL
           AND (completed_at IS NULL OR completed_at >= $1)",
    )
    .bind(inicio.to_rfc3339_opts(SecondsFormat::Millis, true))
    .fetch_all(bd)
    .await?;
    let elementos: Vec<_> = filas
        .into_iter()
        .filter_map(|(due, hecho)| Some((fecha(Some(due))?, fecha(hecho))))
        .collect();
    Ok(crate::icono::estado_del_dia(&elementos, inicio, fin))
}

/// Texto ISO 8601 de la base de datos → fecha UTC.
fn fecha(texto: Option<String>) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(texto?.as_str())
        .ok()
        .map(|d| d.with_timezone(&Utc))
}

/// La más temprana de dos fechas que pueden faltar.
fn antes(a: Option<DateTime<Utc>>, b: Option<DateTime<Utc>>) -> Option<DateTime<Utc>> {
    a.into_iter().chain(b).min()
}

/// Cuándo toca, para el aviso: "Hoy, 17:30", "Hoy" o "24/12, 10:00".
fn describir<Tz: TimeZone>(
    due_at: DateTime<Utc>,
    has_time: bool,
    ahora: DateTime<Utc>,
    tz: &Tz,
) -> String {
    let (local, hoy) = (
        due_at.with_timezone(tz).naive_local(),
        ahora.with_timezone(tz),
    );
    let dia = if local.date() == hoy.date_naive() {
        "Hoy".to_owned()
    } else {
        local.format("%d/%m").to_string()
    };
    if has_time {
        format!("{dia}, {}", local.format("%H:%M"))
    } else {
        dia
    }
}

/// Cuánto falta, para un aviso previo: "En 30 min · 10:00" o, si es otro día, "Mañana, 10:00".
fn describir_previo<Tz: TimeZone>(due_at: DateTime<Utc>, ahora: DateTime<Utc>, tz: &Tz) -> String {
    let local = due_at.with_timezone(tz).naive_local();
    let hoy = ahora.with_timezone(tz).date_naive();
    let hora = local.format("%H:%M");
    // Redondeado: el aviso sale unos milisegundos después de su momento.
    let minutos = ((due_at - ahora).num_seconds() + 30) / 60;
    if local.date() != hoy && minutos >= 12 * 60 {
        return if Some(local.date()) == hoy.succ_opt() {
            format!("Mañana, {hora}")
        } else {
            describir(due_at, true, ahora, tz)
        };
    }
    let falta = match (minutos / 60, minutos % 60) {
        (0, m) => format!("{} min", m.max(1)),
        (h, 0) => format!("{h} h"),
        (h, m) => format!("{h} h {m} min"),
    };
    format!("En {falta} · {hora}")
}

/// Texto de la notificación de macOS. En la tarjeta, lo importante y lo insistente son marcas.
fn cuerpo(aviso: &Aviso) -> String {
    match (aviso.insistente, aviso.importante) {
        (true, _) => format!("Insistente · {}", aviso.cuando),
        (false, true) => format!("Importante · {}", aviso.cuando),
        _ => aviso.cuando.clone(),
    }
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
        assert_eq!(hora_del_aviso(due, true, &madrid(), nueve()), Some(due));
    }

    #[test]
    fn sin_hora_avisa_a_la_hora_por_defecto_de_su_dia() {
        // Medianoche del 11 en Madrid = 23:00 UTC del 10 → aviso el 11 a las 9:00 de Madrid.
        let due = utc("2026-12-10T23:00:00Z");
        assert_eq!(
            hora_del_aviso(due, false, &madrid(), nueve()),
            Some(utc("2026-12-11T08:00:00Z"))
        );
    }

    /// Momentos de algo a las 10:00: (hora UTC, si es previo).
    fn de_las_diez(
        pospuesto: Option<&str>,
        preaviso: Option<i64>,
        cambiado: &str,
        avisado: Option<&str>,
    ) -> Vec<(String, bool)> {
        let el_dia = |hora: &str| utc(&format!("2026-12-10T{hora}:00Z"));
        momentos(
            el_dia("10:00"),
            true,
            pospuesto.map(el_dia),
            preaviso.map(TimeDelta::minutes),
            Some(el_dia(cambiado)),
            avisado.map(el_dia),
        )
        .iter()
        .map(|m| (m.cuando.format("%H:%M").to_string(), m.previo))
        .collect()
    }
    fn son(horas: &[(&str, bool)]) -> Vec<(String, bool)> {
        horas.iter().map(|(h, p)| ((*h).to_owned(), *p)).collect()
    }

    #[test]
    fn con_preaviso_avisa_dos_veces() {
        assert_eq!(
            de_las_diez(None, None, "08:00", None),
            son(&[("10:00", false)])
        );
        assert_eq!(
            de_las_diez(None, Some(30), "08:00", None),
            son(&[("09:30", true), ("10:00", false)])
        );
    }

    #[test]
    fn apuntado_despues_del_preaviso_solo_avisa_a_su_hora() {
        assert_eq!(
            de_las_diez(None, Some(30), "09:40", None),
            son(&[("10:00", false)])
        );
        // Editar el título con el preaviso ya dado no cambia nada.
        assert_eq!(
            de_las_diez(None, Some(30), "09:40", Some("09:30")),
            son(&[("09:30", true), ("10:00", false)])
        );
    }

    #[test]
    fn posponer_antes_de_su_hora_no_pierde_el_aviso_de_la_hora() {
        assert_eq!(
            de_las_diez(Some("09:41"), Some(30), "09:31", Some("09:30")),
            son(&[("09:41", true), ("10:00", false)])
        );
        assert_eq!(
            de_las_diez(Some("09:41"), None, "09:31", None),
            son(&[("09:41", true), ("10:00", false)])
        );
    }

    #[test]
    fn posponer_despues_de_su_hora_lo_sustituye() {
        assert_eq!(
            de_las_diez(Some("10:11"), Some(30), "10:01", Some("10:00")),
            son(&[("10:11", false)])
        );
    }

    #[test]
    fn sin_hora_no_hay_preaviso_y_lo_pospuesto_manda() {
        let nueve = utc("2026-12-10T08:00:00Z");
        let media = Some(TimeDelta::minutes(30));
        let solo = |cuando| {
            vec![Momento {
                cuando,
                previo: false,
            }]
        };
        assert_eq!(momentos(nueve, false, None, media, None, None), solo(nueve));
        let antes = utc("2026-12-10T07:10:00Z");
        assert_eq!(
            momentos(nueve, false, Some(antes), None, None, None),
            solo(antes)
        );
    }

    #[test]
    fn el_de_la_hora_llega_aunque_ya_se_diera_el_preaviso() {
        let (previo, hora) = (utc("2026-12-10T09:30:00Z"), utc("2026-12-10T10:00:00Z"));
        let avisado = Some(utc("2026-12-10T09:30:00.050Z"));
        assert!(debe_avisar(previo, None, None, previo, &madrid()));
        assert!(!debe_avisar(
            previo,
            avisado,
            None,
            utc("2026-12-10T09:31:00Z"),
            &madrid()
        ));
        // También si el Mac dormía a su hora y despierta más tarde.
        assert!(debe_avisar(
            hora,
            avisado,
            None,
            utc("2026-12-10T10:20:00Z"),
            &madrid()
        ));
    }

    #[test]
    fn describe_lo_que_falta() {
        let texto = |ahora, due| describir_previo(utc(due), utc(ahora), &madrid());
        let diez = "2026-12-10T09:00:00Z"; // las 10:00 de Madrid
        assert_eq!(texto("2026-12-10T08:30:00.040Z", diez), "En 30 min · 10:00");
        assert_eq!(texto("2026-12-10T08:00:00Z", diez), "En 1 h · 10:00");
        assert_eq!(texto("2026-12-10T07:30:00Z", diez), "En 1 h 30 min · 10:00");
        assert_eq!(texto("2026-12-09T09:00:00Z", diez), "Mañana, 10:00");
        assert_eq!(texto("2026-12-08T09:00:00Z", diez), "10/12, 10:00");
        // De 23:50 a 00:20: es otro día, pero está al caer.
        assert_eq!(
            texto("2026-12-09T22:50:00Z", "2026-12-09T23:20:00Z"),
            "En 30 min · 00:20"
        );
    }

    #[test]
    fn avisa_lo_que_ya_toca_y_no_se_avisó() {
        let ahora = utc("2026-12-10T11:00:00Z");
        assert!(debe_avisar(
            utc("2026-12-10T10:59:00Z"),
            None,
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
            None,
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
            None,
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
            None,
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn insistente_vuelve_a_avisar_pasado_el_intervalo() {
        let proximo = utc("2026-12-10T10:00:00Z");
        let ultimo = Some(utc("2026-12-10T10:00:00Z"));
        let cinco = Some(TimeDelta::minutes(5));
        assert!(!debe_avisar(
            proximo,
            ultimo,
            cinco,
            utc("2026-12-10T10:04:59Z"),
            &madrid()
        ));
        assert!(debe_avisar(
            proximo,
            ultimo,
            cinco,
            utc("2026-12-10T10:05:00Z"),
            &madrid()
        ));
    }

    #[test]
    fn insistente_sigue_aunque_sea_de_ayer() {
        let proximo = utc("2026-12-09T18:00:00Z");
        let ultimo = Some(utc("2026-12-09T18:00:00Z"));
        let ahora = utc("2026-12-10T09:00:00Z");
        assert!(debe_avisar(
            proximo,
            ultimo,
            Some(TimeDelta::minutes(5)),
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn insistente_pospuesto_espera_a_su_hora() {
        // +10 min: el próximo aviso queda en el futuro y no insiste hasta entonces.
        let pospuesto = utc("2026-12-10T10:20:00Z");
        let ultimo = Some(utc("2026-12-10T10:00:00Z"));
        let ahora = utc("2026-12-10T10:15:00Z");
        assert!(!debe_avisar(
            pospuesto,
            ultimo,
            Some(TimeDelta::minutes(5)),
            ahora,
            &madrid()
        ));
    }

    #[test]
    fn sin_hora_apuntado_despues_de_su_hora_no_avisa() {
        let nueve = utc("2026-12-10T08:00:00Z");
        let once = Some(utc("2026-12-10T10:00:00Z"));
        let anoche = Some(utc("2026-12-09T21:00:00Z"));
        assert!(llega_tarde(nueve, false, false, false, once));
        assert!(!llega_tarde(nueve, false, false, false, anoche));
        assert!(!llega_tarde(nueve, true, false, false, once)); // con hora
        assert!(!llega_tarde(nueve, false, true, false, once)); // pospuesto
        assert!(!llega_tarde(nueve, false, false, true, once)); // insistente
    }

    #[test]
    fn describe_cuando_toca() {
        let ahora = utc("2026-12-10T11:00:00Z");
        let texto = |due, has_time| describir(utc(due), has_time, ahora, &madrid());
        assert_eq!(texto("2026-12-10T16:30:00Z", true), "Hoy, 17:30");
        assert_eq!(texto("2026-12-09T23:00:00Z", false), "Hoy");
        assert_eq!(texto("2026-12-09T18:00:00Z", true), "09/12, 19:00");
    }

    #[test]
    fn ajustes_desde_settings() {
        let filas = vec![
            ("hora_sin_hora".to_owned(), "08:30".to_owned()),
            ("insistencia_min".to_owned(), "10".to_owned()),
            ("atajo".to_owned(), "Alt+Space".to_owned()),
            ("avisos".to_owned(), "macos".to_owned()),
            ("cuenta_atras".to_owned(), "0".to_owned()),
        ];
        assert_eq!(
            ajustes_desde(&filas),
            Ajustes {
                hora_sin_hora: NaiveTime::from_hms_opt(8, 30, 0).unwrap(),
                insistencia: TimeDelta::minutes(10),
                avisos_de_halo: false,
                cuenta_atras: false,
            }
        );
        let malas = vec![("insistencia_min".to_owned(), "0".to_owned())];
        assert_eq!(ajustes_desde(&malas), Ajustes::default());
    }
}

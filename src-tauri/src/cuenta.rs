//! Cuenta atrás en la barra de menú: "Dentista · 12 min" junto al icono en los últimos
//! 15 minutos antes de algo con hora.

use chrono::{DateTime, TimeDelta, Utc};

const DESDE_MINUTOS: i64 = 15;
/// La barra es de todos: el título, corto.
const LETRAS: usize = 18;

/// Qué poner ahora junto al icono (None: nada) y cuándo cambia, para despertar justo entonces.
#[derive(Debug, Default, PartialEq)]
pub struct Cuenta {
    pub texto: Option<String>,
    pub cambia: Option<DateTime<Utc>>,
}

/// `proximos`: cuándo avisa a su hora cada elemento con hora, y su título. Solo cuenta lo que
/// falta por llegar antes de `fin_de_hoy`.
pub fn cuenta_atras<'a>(
    proximos: impl Iterator<Item = (DateTime<Utc>, &'a str)>,
    ahora: DateTime<Utc>,
    fin_de_hoy: DateTime<Utc>,
) -> Cuenta {
    let Some((hora, titulo)) = proximos
        .filter(|(hora, _)| *hora > ahora && *hora < fin_de_hoy)
        .min_by_key(|(hora, _)| *hora)
    else {
        return Cuenta::default();
    };
    let falta = hora - ahora;
    let empieza = TimeDelta::minutes(DESDE_MINUTOS);
    if falta > empieza {
        return Cuenta {
            texto: None,
            cambia: Some(hora - empieza),
        };
    }
    // Hacia arriba: a las 9:48:30, para las 10:00 faltan "12 min", y a las 9:49, "11 min".
    let minutos = (falta.num_milliseconds() + 59_999) / 60_000;
    let cuanto = if minutos <= 1 {
        "ahora".to_owned()
    } else {
        format!("{minutos} min")
    };
    Cuenta {
        texto: Some(format!("{} · {cuanto}", recortar(titulo))),
        cambia: Some(hora - TimeDelta::minutes(minutos - 1)),
    }
}

fn recortar(titulo: &str) -> String {
    if titulo.chars().count() <= LETRAS {
        return titulo.to_owned();
    }
    let corto: String = titulo.chars().take(LETRAS - 1).collect();
    format!("{}…", corto.trim_end())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc(hora: &str) -> DateTime<Utc> {
        DateTime::parse_from_rfc3339(&format!("2026-12-10T{hora}Z"))
            .unwrap()
            .with_timezone(&Utc)
    }
    fn a_las(ahora: &str, elementos: &[(&str, &str)]) -> Cuenta {
        let proximos = elementos.iter().map(|(hora, titulo)| (utc(hora), *titulo));
        cuenta_atras(proximos, utc(ahora), utc("23:00:00"))
    }
    fn texto(ahora: &str) -> Option<String> {
        a_las(ahora, &[("10:00:00", "Dentista")]).texto
    }

    #[test]
    fn aparece_baja_y_desaparece() {
        assert_eq!(texto("09:44:59"), None);
        assert_eq!(texto("09:45:00").unwrap(), "Dentista · 15 min");
        assert_eq!(texto("09:48:00").unwrap(), "Dentista · 12 min");
        assert_eq!(texto("09:48:30").unwrap(), "Dentista · 12 min");
        assert_eq!(texto("09:58:59").unwrap(), "Dentista · 2 min");
        assert_eq!(texto("09:59:00").unwrap(), "Dentista · ahora");
        assert_eq!(texto("09:59:59").unwrap(), "Dentista · ahora");
        assert_eq!(texto("10:00:00"), None);
    }

    #[test]
    fn despierta_justo_cuando_cambia() {
        let cambia = |ahora| a_las(ahora, &[("10:00:00", "Dentista")]).cambia;
        assert_eq!(cambia("08:00:00"), Some(utc("09:45:00")));
        assert_eq!(cambia("09:45:00"), Some(utc("09:46:00")));
        assert_eq!(cambia("09:48:30"), Some(utc("09:49:00")));
        assert_eq!(cambia("09:59:10"), Some(utc("10:00:00")));
        assert_eq!(cambia("10:00:00"), None);
    }

    #[test]
    fn cuenta_lo_mas_cercano_de_hoy() {
        let varios = [("10:10:00", "Luego"), ("10:05:00", "Antes")];
        assert_eq!(a_las("10:00:00", &varios).texto.unwrap(), "Antes · 5 min");
        assert_eq!(
            a_las("22:55:00", &[("23:05:00", "Mañana")]),
            Cuenta::default()
        );
    }

    #[test]
    fn recorta_el_titulo() {
        let largo = [("10:00:00", "Llamar a la aseguradora del coche")];
        assert_eq!(
            a_las("09:50:00", &largo).texto.unwrap(),
            "Llamar a la asegu… · 10 min"
        );
        assert_eq!(recortar("Reunión de equipos"), "Reunión de equipos"); // 18 justas
        assert_eq!(recortar("Llamar a la tía de Ana"), "Llamar a la tía d…");
    }
}

//! Icono de la barra de menú que cuenta el día.
//!
//! Es un icono "template" (solo importa la transparencia: macOS lo tiñe en claro u oscuro).
//! - Sin nada para hoy: el aro completo con el punto central (el icono de siempre).
//! - Con cosas para hoy: el aro tenue y, encima, un arco que se cierra según lo hecho.
//! - Con algo atrasado: un punto más en la esquina superior derecha.

use chrono::{DateTime, Utc};

/// Lado del icono en píxeles (22 pt a 2x).
pub const LADO: u32 = 44;

/// Cómo va el día, para dibujar el icono.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EstadoDelDia {
    /// Proporción hecha de lo de hoy (0 a 1), o None si no hay nada para hoy.
    pub progreso: Option<f64>,
    /// Hay algo pendiente de días anteriores.
    pub atrasadas: bool,
}

/// Cuenta lo de hoy: pendientes con fecha hasta el final de hoy y lo completado hoy
/// que tocaba hoy o antes. `elementos`: (due_at, completed_at) de los no borrados.
pub fn estado_del_dia(
    elementos: &[(DateTime<Utc>, Option<DateTime<Utc>>)],
    inicio_de_hoy: DateTime<Utc>,
    fin_de_hoy: DateTime<Utc>,
) -> EstadoDelDia {
    let (mut hechos, mut pendientes, mut atrasadas) = (0u32, 0u32, false);
    for (due_at, completed_at) in elementos {
        if *due_at >= fin_de_hoy {
            continue;
        }
        match completed_at {
            Some(c) if *c >= inicio_de_hoy => hechos += 1,
            Some(_) => {}
            None => {
                pendientes += 1;
                atrasadas |= *due_at < inicio_de_hoy;
            }
        }
    }
    let total = hechos + pendientes;
    EstadoDelDia {
        progreso: (total > 0).then(|| f64::from(hechos) / f64::from(total)),
        atrasadas,
    }
}

/// Dibuja el icono en RGBA (negro con transparencia), con suavizado por supermuestreo.
pub fn dibujar(estado: EstadoDelDia) -> Vec<u8> {
    dibujar_latiendo(estado, 0.0)
}

/// Igual, con el punto central hinchado: `latido` va de 0 (reposo) a 1.
pub fn dibujar_latiendo(estado: EstadoDelDia, latido: f64) -> Vec<u8> {
    const SS: u32 = 4;
    let centro = LADO as f64 / 2.0;
    let mut rgba = vec![0u8; (LADO * LADO * 4) as usize];

    for y in 0..LADO {
        for x in 0..LADO {
            let mut suma = 0.0;
            for i in 0..SS {
                for j in 0..SS {
                    let px = x as f64 + (i as f64 + 0.5) / SS as f64;
                    let py = y as f64 + (j as f64 + 0.5) / SS as f64;
                    suma += opacidad(px - centro, py - centro, px, py, estado, latido);
                }
            }
            rgba[((y * LADO + x) * 4 + 3) as usize] =
                (255.0 * suma / (SS * SS) as f64).round() as u8;
        }
    }
    rgba
}

/// Opacidad de un punto: (dx, dy) respecto al centro; (x, y) absolutos.
fn opacidad(dx: f64, dy: f64, x: f64, y: f64, estado: EstadoDelDia, latido: f64) -> f64 {
    const ARO: (f64, f64) = (13.5, 17.0);
    const PUNTO: f64 = 6.0;
    const CRECE: f64 = 4.5; // sin llegar a tocar el aro
    const AVISO: (f64, f64, f64) = (39.0, 5.0, 4.5); // centro x, centro y, radio

    let r = dx.hypot(dy);
    if r <= PUNTO + CRECE * latido {
        return 1.0;
    }
    if estado.atrasadas && (x - AVISO.0).hypot(y - AVISO.1) <= AVISO.2 {
        return 1.0;
    }
    if (ARO.0..=ARO.1).contains(&r) {
        return match estado.progreso {
            None => 1.0,
            Some(p) => {
                // Ángulo desde arriba, en el sentido de las agujas del reloj, de 0 a 1.
                let angulo = (dx.atan2(-dy) / std::f64::consts::TAU).rem_euclid(1.0);
                if angulo <= p { 1.0 } else { 0.3 }
            }
        };
    }
    0.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc(t: &str) -> DateTime<Utc> {
        DateTime::parse_from_rfc3339(t).unwrap().with_timezone(&Utc)
    }

    const INICIO: &str = "2026-12-09T23:00:00Z"; // medianoche del 10 en Madrid
    const FIN: &str = "2026-12-10T23:00:00Z";

    #[test]
    fn cuenta_lo_de_hoy() {
        let elementos = [
            (
                utc("2026-12-10T09:00:00Z"),
                Some(utc("2026-12-10T09:05:00Z")),
            ), // hecho hoy
            (utc("2026-12-10T16:00:00Z"), None), // pendiente hoy
            (utc("2026-12-11T09:00:00Z"), None), // mañana: fuera
            (
                utc("2026-12-08T09:00:00Z"),
                Some(utc("2026-12-08T10:00:00Z")),
            ), // hecho otro día
        ];
        let estado = estado_del_dia(&elementos, utc(INICIO), utc(FIN));
        assert_eq!(
            estado,
            EstadoDelDia {
                progreso: Some(0.5),
                atrasadas: false
            }
        );
    }

    #[test]
    fn detecta_atrasadas() {
        let elementos = [(utc("2026-12-08T09:00:00Z"), None)];
        let estado = estado_del_dia(&elementos, utc(INICIO), utc(FIN));
        assert_eq!(
            estado,
            EstadoDelDia {
                progreso: Some(0.0),
                atrasadas: true
            }
        );
    }

    #[test]
    fn sin_nada_para_hoy() {
        let estado = estado_del_dia(&[], utc(INICIO), utc(FIN));
        assert_eq!(
            estado,
            EstadoDelDia {
                progreso: None,
                atrasadas: false
            }
        );
    }

    fn alfa(rgba: &[u8], x: u32, y: u32) -> u8 {
        rgba[((y * LADO + x) * 4 + 3) as usize]
    }

    #[test]
    fn el_arco_cubre_lo_hecho() {
        // A la mitad: el lado derecho del aro, opaco; el izquierdo, tenue.
        let rgba = dibujar(EstadoDelDia {
            progreso: Some(0.5),
            atrasadas: false,
        });
        assert_eq!(rgba.len(), (LADO * LADO * 4) as usize);
        assert_eq!(alfa(&rgba, 22, 22), 255); // punto central
        assert_eq!(alfa(&rgba, 22 + 15, 22), 255); // derecha
        assert!(alfa(&rgba, 22 - 16, 22) < 100); // izquierda
    }

    #[test]
    fn punto_de_atrasadas() {
        let sin = dibujar(EstadoDelDia {
            progreso: None,
            atrasadas: false,
        });
        let con = dibujar(EstadoDelDia {
            progreso: None,
            atrasadas: true,
        });
        assert_eq!(alfa(&sin, 39, 5), 0);
        assert_eq!(alfa(&con, 39, 5), 255);
    }
}

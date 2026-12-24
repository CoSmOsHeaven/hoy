//! Posiciones en puntos con el origen arriba a la izquierda: en macOS son las mismas en
//! todas las pantallas, sea cual sea su escala.

use serde::Serialize;
use tauri::{AppHandle, Monitor, Runtime};

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Punto {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Zona {
    pub x: f64,
    pub y: f64,
    pub ancho: f64,
    pub alto: f64,
}

impl Zona {
    pub fn de_monitor(m: &Monitor) -> Self {
        let escala = m.scale_factor();
        Self {
            x: f64::from(m.position().x) / escala,
            y: f64::from(m.position().y) / escala,
            ancho: f64::from(m.size().width) / escala,
            alto: f64::from(m.size().height) / escala,
        }
    }

    pub fn contiene(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.ancho && y >= self.y && y < self.y + self.alto
    }

    pub fn centro(&self) -> Punto {
        Punto {
            x: self.x + self.ancho / 2.0,
            y: self.y + self.alto / 2.0,
        }
    }

    pub fn abajo(&self) -> f64 {
        self.y + self.alto
    }

    pub fn toca(&self, otra: &Zona) -> bool {
        self.x < otra.x + otra.ancho
            && otra.x < self.x + self.ancho
            && self.y < otra.abajo()
            && otra.y < self.abajo()
    }

    /// Zona de `ancho` × `alto` centrada bajo esta (el anillo), sin salirse de `pantalla`.
    pub fn colgar(&self, ancho: f64, alto: f64, hueco: f64, pantalla: Zona) -> Zona {
        let x = self.centro().x - ancho / 2.0;
        let y = self.abajo() + hueco;
        Zona {
            x: x.min(pantalla.x + pantalla.ancho - ancho - MARGEN_BORDE)
                .max(pantalla.x + MARGEN_BORDE),
            y: y.min(pantalla.abajo() - alto - MARGEN_BORDE)
                .max(pantalla.y),
            ancho,
            alto,
        }
    }
}

/// Separación mínima con los bordes de la pantalla.
const MARGEN_BORDE: f64 = 8.0;

/// La pantalla en la que está `zona`. Se mira solo en horizontal si no cae dentro de ninguna:
/// sobre una app a pantalla completa, la barra de menú se esconde por encima del borde.
pub fn pantalla_de(zona: Zona, pantallas: &[Zona]) -> Option<Zona> {
    let c = zona.centro();
    pantallas
        .iter()
        .find(|p| p.contiene(c.x, c.y))
        .or_else(|| {
            pantallas
                .iter()
                .filter(|p| p.contiene(c.x, p.y))
                .min_by(|a, b| (a.y - c.y).abs().total_cmp(&(b.y - c.y).abs()))
        })
        .copied()
}

pub fn pantallas<R: Runtime>(app: &AppHandle<R>) -> Vec<Zona> {
    app.available_monitors()
        .map(|m| m.iter().map(Zona::de_monitor).collect())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    const PORTATIL: Zona = Zona {
        x: 0.0,
        y: 0.0,
        ancho: 1512.0,
        alto: 982.0,
    };
    // Encima del portátil y más ancha, como un monitor de sobremesa a 1×.
    const EXTERNA: Zona = Zona {
        x: -900.0,
        y: -1440.0,
        ancho: 3440.0,
        alto: 1440.0,
    };

    fn anillo(x: f64, y: f64) -> Zona {
        Zona {
            x,
            y,
            ancho: 22.0,
            alto: 24.0,
        }
    }

    #[test]
    fn cuelga_centrada_bajo_el_anillo() {
        let z = anillo(1000.0, 0.0).colgar(360.0, 480.0, 0.0, PORTATIL);
        assert_eq!((z.x, z.y), (831.0, 24.0));
    }

    #[test]
    fn no_se_sale_por_los_lados_ni_por_abajo() {
        let z = anillo(1480.0, 0.0).colgar(360.0, 480.0, 0.0, PORTATIL);
        assert_eq!(z.x, 1512.0 - 360.0 - 8.0);
        let z = anillo(-899.0, -1440.0).colgar(360.0, 480.0, 1200.0, EXTERNA);
        assert_eq!((z.x, z.y), (-892.0, -488.0));
    }

    #[test]
    fn encuentra_la_pantalla_del_anillo() {
        let todas = [PORTATIL, EXTERNA];
        assert_eq!(pantalla_de(anillo(1000.0, 0.0), &todas), Some(PORTATIL));
        assert_eq!(pantalla_de(anillo(1000.0, -1440.0), &todas), Some(EXTERNA));
        // Barra escondida: por encima del borde de la externa no hay ninguna pantalla.
        assert_eq!(pantalla_de(anillo(1000.0, -1470.0), &todas), Some(EXTERNA));
        assert_eq!(pantalla_de(anillo(9000.0, 0.0), &todas), None);
    }

    #[test]
    fn con_la_barra_escondida_no_queda_fuera() {
        let z = anillo(1000.0, -1500.0).colgar(340.0, 124.0, 6.0, EXTERNA);
        assert_eq!(z.y, -1440.0);
    }
}

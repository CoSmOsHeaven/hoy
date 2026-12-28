//! El aviso propio: una isla negra que crece desde la muesca de la pantalla del Mac. Sin muesca,
//! flota centrada bajo la barra de menú.
//!
//! Tiene que responder al primer clic sin quitarle el foco a la app en la que estás. Una
//! ventana normal no puede: aunque no acepte el foco, un clic en ella activa Halo. Solo lo
//! evita un NSPanel "no activable", y tiene que nacer así (macOS no hace caso si se cambia
//! después). Por eso Tauri crea la ventana "aviso", que nunca se enseña, y su contenido se
//! muda a un panel propio: con el panel se trabaja aquí, no con las funciones de Tauri.
//!
//! La tarjeta no toca los datos: manda la respuesta al panel de Hoy, como las notificaciones
//! (ver avisos.rs). Se ve en src/ventanas/Aviso.tsx.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tokio::sync::Notify;

use crate::geometria::Zona;
use crate::{avisos, bandeja};

pub const VENTANA_AVISO: &str = "aviso";

/// Evento con el que la ventana recibe lo que tiene que enseñar.
const EVENTO_TARJETA: &str = "tarjeta";
/// Evento con su forma: pegada a la muesca o flotando.
const EVENTO_FORMA: &str = "tarjeta-forma";
/// Evento con si el tiempo está parado: el anillo deja de vaciarse.
const EVENTO_PARADA: &str = "tarjeta-parada";

/// Tamaño en puntos del hueco de la isla, que se abre dentro (Aviso.tsx y estilos.css): su ancho
/// lleva las curvas que la unen a la pantalla y su alto, el rebote al abrirse.
const ANCHO: f64 = 360.0;
/// Lo que hay bajo la cabecera (la franja de la muesca), con un título de dos líneas.
const CUERPO: f64 = 98.0;
/// Alto de la cabecera cuando flota.
const CABECERA: f64 = 32.0;
/// Hueco con la barra de menú, o con el panel si está abierto.
const HUECO: f64 = 6.0;

/// Lo normal se retira solo pasado este tiempo a la vista; se queda en Hoy. Es lo que tarda en
/// vaciarse el anillo (estilos.css).
const A_LA_VISTA: Duration = Duration::from_secs(20);
const TIC: Duration = Duration::from_millis(500);

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Aviso {
    pub item_id: String,
    pub titulo: String,
    /// "Hoy, 17:30" o, si es un preaviso, "En 30 min · 10:00".
    pub cuando: String,
    pub importante: bool,
    /// Se queda hasta que respondas.
    pub insistente: bool,
    /// Cuándo tocaba avisar: si cambia, este aviso ya no vale.
    #[serde(skip)]
    pub momento: DateTime<Utc>,
}

/// Lo que pinta la ventana: el primer aviso y cuántos esperan detrás.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Vista {
    aviso: Option<Aviso>,
    mas: usize,
}

/// De dónde sale la isla.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Forma {
    /// Ancho de la muesca a la que va pegada. Sin ella, flota.
    muesca: Option<f64>,
    /// Alto de su cabecera.
    cabecera: f64,
}

/// Los avisos sin responder. Solo se ve el primero: van del más antiguo al más nuevo, pero lo
/// insistente detrás, porque se queda hasta que respondas y taparía lo que acaba de llegar.
#[derive(Default)]
struct Cola {
    avisos: Vec<Aviso>,
    /// Tiempo que lleva a la vista el primero.
    visto: Duration,
}

impl Cola {
    /// Añade un aviso. Si el elemento ya tenía uno (insiste, o llega su hora tras el
    /// preaviso), lo sustituye en su sitio. `mirando`: el primero no se cambia, que el clic
    /// puede estar en camino.
    fn poner(&mut self, aviso: Aviso, mirando: bool) {
        match self.avisos.iter().position(|a| a.item_id == aviso.item_id) {
            // Su preaviso no insistía y ahora sí: detrás de lo normal, como los demás.
            Some(i) if aviso.insistente && !self.avisos[i].insistente && !(i == 0 && mirando) => {
                self.dejar(|a| a.item_id != aviso.item_id);
                self.avisos.push(aviso);
            }
            Some(i) => {
                self.avisos[i] = aviso;
                if i == 0 {
                    self.visto = Duration::ZERO;
                }
            }
            None => {
                let fin = self.avisos.len();
                let insistente = self.avisos.iter().position(|a| a.insistente);
                let sitio = match insistente {
                    Some(i) if !aviso.insistente => i.max(usize::from(mirando)),
                    _ => fin,
                };
                self.avisos.insert(sitio, aviso);
                if sitio == 0 {
                    self.visto = Duration::ZERO;
                }
            }
        }
    }

    /// Deja solo los que cumplen `vale`. Si el primero se va, el siguiente empieza de cero.
    fn dejar(&mut self, vale: impl Fn(&Aviso) -> bool) {
        let primero = self.avisos.first().map(|a| a.item_id.clone());
        self.avisos.retain(vale);
        if self.avisos.first().map(|a| &a.item_id) != primero.as_ref() {
            self.visto = Duration::ZERO;
        }
    }

    /// Pone la cola al día con la base de datos. `vigentes`: el aviso que toca ahora de cada
    /// elemento pendiente. Se va lo completado, borrado, movido o pospuesto. El de prueba se queda.
    fn conciliar(&mut self, vigentes: &HashMap<String, Aviso>) {
        self.dejar(|a| {
            a.item_id == avisos::PRUEBA
                || vigentes
                    .get(&a.item_id)
                    .is_some_and(|v| v.momento == a.momento)
        });
        for a in &mut self.avisos {
            if let Some(v) = vigentes.get(&a.item_id) {
                a.titulo.clone_from(&v.titulo);
                a.importante = v.importante;
            }
        }
    }

    /// Pasa el tiempo para el primero. Lo insistente no se retira.
    fn avanzar(&mut self, cuanto: Duration) {
        if self.avisos.first().is_none_or(|a| a.insistente) {
            return;
        }
        self.visto += cuanto;
        if self.visto >= A_LA_VISTA {
            self.avisos.remove(0);
            self.visto = Duration::ZERO;
        }
    }

    fn vista(&self) -> Vista {
        Vista {
            aviso: self.avisos.first().cloned(),
            mas: self.avisos.len().saturating_sub(1),
        }
    }
}

/// Estado de la app (`app.manage`).
#[derive(Default)]
pub struct Tarjeta {
    cola: Mutex<Cola>,
    /// Lo último que se mandó pintar.
    pintada: Mutex<Option<Vista>>,
    /// Dónde está la tarjeta, para saber si el ratón está encima.
    zona: Mutex<Option<Zona>>,
    forma: Mutex<Option<Forma>>,
    /// Hay algo nuevo en la cola: el reloj vuelve a andar.
    despertar: Notify,
}

/// Prepara la ventana y el reloj que retira los avisos. Se llama una vez, al arrancar.
pub fn preparar(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    if let Some(ventana) = app.get_webview_window(VENTANA_AVISO) {
        crate::ventanas::con_ns_window(&ventana, nativo::mudar);
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let tarjeta = app.state::<Tarjeta>();
        let mut parada = false;
        loop {
            if tarjeta.cola.lock().unwrap().avisos.is_empty() {
                tarjeta.despertar.notified().await;
                continue;
            }
            tokio::time::sleep(TIC).await;
            // Mientras lo miras (o si no puedes verlo, con la sesión bloqueada) no corre el tiempo.
            let ahora_parada = raton_encima(&tarjeta) || sesion_bloqueada();
            if ahora_parada != parada {
                parada = ahora_parada;
                let _ = app.emit_to(VENTANA_AVISO, EVENTO_PARADA, parada);
            }
            if !parada {
                cambiar(&app, |cola| cola.avanzar(TIC));
            }
        }
    });
}

/// Enseña un aviso nuevo, con el sonido de alerta de macOS.
pub fn lanzar<R: Runtime>(app: &AppHandle<R>, aviso: Aviso) {
    println!("[tarjeta] aviso de '{}' ({})", aviso.titulo, aviso.cuando);
    let mirando = raton_encima(&app.state::<Tarjeta>());
    cambiar(app, |cola| cola.poner(aviso, mirando));
    app.state::<Tarjeta>().despertar.notify_one();
    bandeja::latir_icono(app.clone());
    #[cfg(target_os = "macos")]
    let _ = app.run_on_main_thread(|| objc2_app_kit::NSBeep());
}

/// El programador ha releído los datos: fuera lo que ya no toca.
pub fn conciliar<R: Runtime>(app: &AppHandle<R>, vigentes: &HashMap<String, Aviso>) {
    cambiar(app, |cola| cola.conciliar(vigentes));
}

/// Cambia la cola y, si se nota, repinta la tarjeta, la enseña o la esconde.
fn cambiar<R: Runtime>(app: &AppHandle<R>, cambio: impl FnOnce(&mut Cola)) {
    let tarjeta = app.state::<Tarjeta>();
    let vista = {
        let mut cola = tarjeta.cola.lock().unwrap();
        cambio(&mut cola);
        let vista = cola.vista();
        let mut pintada = tarjeta.pintada.lock().unwrap();
        if pintada.as_ref() == Some(&vista) {
            return;
        }
        *pintada = Some(vista.clone());
        // Con el cerrojo puesto: dos cambios seguidos llegan en su orden.
        let _ = app.emit_to(VENTANA_AVISO, EVENTO_TARJETA, &vista);
        vista
    };
    if vista.aviso.is_some() {
        colocar(app);
    } else {
        *tarjeta.zona.lock().unwrap() = None;
        #[cfg(target_os = "macos")]
        let _ = app.run_on_main_thread(nativo::esconder);
    }
}

/// Pone la tarjeta en su sitio (y la enseña si no se veía): centrada arriba en la pantalla del
/// Mac, esté donde esté el icono. Si el panel abierto ocupa ese hueco, flota debajo de él. Se
/// llama también al abrir y cerrar el panel.
pub fn colocar<R: Runtime>(app: &AppHandle<R>) {
    let copia = app.clone();
    let _ = app.run_on_main_thread(move || {
        let app = copia;
        let tarjeta = app.state::<Tarjeta>();
        if tarjeta.cola.lock().unwrap().avisos.is_empty() {
            return;
        }
        #[cfg(target_os = "macos")]
        if let Some((pantalla, barra, muesca)) = nativo::pantalla_del_mac() {
            let (zona, forma) = sitio(pantalla, barra, muesca, bandeja::zona_si_abierto(&app));
            *tarjeta.zona.lock().unwrap() = Some(zona);
            *tarjeta.forma.lock().unwrap() = Some(forma);
            let _ = app.emit_to(VENTANA_AVISO, EVENTO_FORMA, forma);
            nativo::ensenar(zona);
        }
    });
}

/// Hueco de la tarjeta en `pantalla`. `barra`: lo que ocupan arriba la barra de menú o la muesca.
fn sitio(pantalla: Zona, barra: f64, muesca: Option<f64>, panel: Option<Zona>) -> (Zona, Forma) {
    if muesca.is_some() {
        let zona = Zona {
            x: pantalla.centro().x - ANCHO / 2.0,
            y: pantalla.y,
            ancho: ANCHO,
            alto: barra + CUERPO,
        };
        if !panel.is_some_and(|p| p.toca(&zona)) {
            let cabecera = barra;
            return (zona, Forma { muesca, cabecera });
        }
    }
    let techo = Zona {
        alto: barra,
        ..pantalla
    };
    let alto = CABECERA + CUERPO;
    let zona = techo.colgar(ANCHO, alto, HUECO, pantalla);
    let zona = match panel.filter(|p| p.toca(&zona)) {
        Some(p) => techo.colgar(ANCHO, alto, p.abajo() - techo.abajo() + HUECO, pantalla),
        None => zona,
    };
    let forma = Forma {
        muesca: None,
        cabecera: CABECERA,
    };
    (zona, forma)
}

/// Lo que hay que pintar al cargar la ventana: un aviso puede llegar antes de que escuche.
#[tauri::command]
pub fn tarjeta_actual(tarjeta: tauri::State<'_, Tarjeta>) -> Vista {
    tarjeta.cola.lock().unwrap().vista()
}

/// Su forma, si ya ha salido alguna vez.
#[tauri::command]
pub fn tarjeta_forma(tarjeta: tauri::State<'_, Tarjeta>) -> Option<Forma> {
    *tarjeta.forma.lock().unwrap()
}

/// Un clic en la tarjeta. `accion`: "hecho", "posponer", "tarde", "noche", "manana" o "abrir".
#[tauri::command]
pub fn responder_aviso(app: AppHandle, item_id: String, accion: String) {
    cambiar(&app, |cola| cola.dejar(|a| a.item_id != item_id));
    if accion == avisos::ABRIR {
        bandeja::abrir_panel(&app);
    }
    avisos::pasar_al_panel(&app, accion, item_id);
}

#[cfg(target_os = "macos")]
fn raton_encima(tarjeta: &Tarjeta) -> bool {
    let zona = *tarjeta.zona.lock().unwrap();
    let raton = nativo::raton();
    zona.is_some_and(|z| z.contiene(raton.x, raton.y))
}

#[cfg(target_os = "macos")]
fn sesion_bloqueada() -> bool {
    use objc2::runtime::AnyObject;
    use objc2_foundation::{NSDictionary, NSString, ns_string};
    let Some(sesion) = objc2_core_graphics::CGSessionCopyCurrentDictionary() else {
        return false;
    };
    // SAFETY: CFDictionary y NSDictionary son el mismo objeto, y sus claves son textos.
    let sesion: &NSDictionary<NSString, AnyObject> =
        unsafe { &*(&raw const *sesion).cast::<NSDictionary<NSString, AnyObject>>() };
    // La clave solo está mientras la pantalla está bloqueada.
    sesion
        .objectForKey(ns_string!("CGSSessionScreenIsLocked"))
        .is_some()
}

#[cfg(not(target_os = "macos"))]
fn raton_encima(_: &Tarjeta) -> bool {
    false
}

#[cfg(not(target_os = "macos"))]
fn sesion_bloqueada() -> bool {
    false
}

/// El panel de AppKit. Todo en el hilo principal, salvo `raton`.
#[cfg(target_os = "macos")]
mod nativo {
    use std::cell::{Cell, RefCell};
    use std::time::Duration;

    use objc2::{MainThreadMarker, MainThreadOnly, msg_send, rc::Retained};
    use objc2_app_kit::{
        NSBackingStoreType, NSColor, NSEvent, NSPanel, NSScreen, NSStatusWindowLevel, NSView,
        NSWindow, NSWindowCollectionBehavior as Espacios, NSWindowStyleMask,
    };
    use objc2_foundation::{NSPoint, NSRect, NSSize};

    use crate::geometria::{Punto, Zona};

    objc2::define_class!(
        // SAFETY: NSPanel no pide nada especial a sus subclases, y esta no guarda nada.
        #[unsafe(super(NSPanel))]
        #[name = "HaloPanelAviso"]
        #[thread_kind = MainThreadOnly]
        struct PanelAviso;

        impl PanelAviso {
            #[unsafe(method(canBecomeKeyWindow))]
            fn puede_tener_el_teclado(&self) -> bool {
                false
            }

            #[unsafe(method(canBecomeMainWindow))]
            fn puede_ser_la_principal(&self) -> bool {
                false
            }
        }
    );

    thread_local! {
        static PANEL: RefCell<Option<Retained<PanelAviso>>> = const { RefCell::new(None) };
        /// Cuántas veces se ha enseñado o escondido: quitarla tarde no vale si ha vuelto a salir.
        static VEZ: Cell<u32> = const { Cell::new(0) };
    }

    /// Lo que se le deja para decir lo respondido y recogerse antes de quitarla (Aviso.tsx).
    const RECOGERSE: Duration = Duration::from_millis(1600);

    /// Crea el panel y muda a él el contenido de la ventana de Tauri.
    pub fn mudar(ventana: &NSWindow) {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let Some(contenido) = ventana.contentView() else {
            return;
        };
        // SAFETY: es el inicializador de NSWindow, con sus tipos.
        let panel: Retained<PanelAviso> = unsafe {
            msg_send![
                PanelAviso::alloc(mtm),
                initWithContentRect: ventana.frame(),
                styleMask: NSWindowStyleMask::Borderless | NSWindowStyleMask::NonactivatingPanel,
                backing: NSBackingStoreType::Buffered,
                defer: false,
            ]
        };
        // SAFETY: el panel lo guardamos nosotros; nunca se cierra, solo se esconde.
        unsafe { panel.setReleasedWhenClosed(false) };
        ventana.setContentView(Some(&NSView::new(mtm)));
        panel.setContentView(Some(&contenido));
        panel.setOpaque(false);
        panel.setBackgroundColor(Some(&NSColor::clearColor()));
        // La isla cambia de forma dentro: la sombra de macOS se quedaría con la de antes.
        panel.setHasShadow(false);
        panel.setLevel(NSStatusWindowLevel);
        // Al cerrar otras ventanas se oculta la app para devolver el foco: esta se queda.
        panel.setCanHide(false);
        panel.setHidesOnDeactivate(false);
        // En todos los escritorios, también sobre las apps a pantalla completa.
        panel.setCollectionBehavior(
            Espacios::CanJoinAllSpaces
                | Espacios::FullScreenAuxiliary
                | Espacios::Stationary
                | Espacios::IgnoresCycle,
        );
        PANEL.with(|p| *p.borrow_mut() = Some(panel));
    }

    fn con_panel(f: impl FnOnce(&PanelAviso)) {
        PANEL.with(|p| {
            if let Some(panel) = p.borrow().as_ref() {
                f(panel);
            }
        });
    }

    fn otra_vez() -> u32 {
        VEZ.with(|v| {
            v.set(v.get().wrapping_add(1));
            v.get()
        })
    }

    /// Alto de la pantalla principal: AppKit cuenta desde su borde de abajo y hacia arriba.
    fn alto_principal(mtm: MainThreadMarker) -> f64 {
        NSScreen::screens(mtm)
            .firstObject()
            .map_or(0.0, |p| p.frame().size.height)
    }

    fn rect(z: Zona, mtm: MainThreadMarker) -> NSRect {
        NSRect::new(
            NSPoint::new(z.x, alto_principal(mtm) - z.abajo()),
            NSSize::new(z.ancho, z.alto),
        )
    }

    /// La pantalla integrada del Mac, lo que ocupan arriba la barra de menú o la muesca, y el
    /// ancho de la muesca si tiene. Con la tapa cerrada (o en un Mac de sobremesa), la principal.
    pub fn pantalla_del_mac() -> Option<(Zona, f64, Option<f64>)> {
        let mtm = MainThreadMarker::new()?;
        let pantallas = NSScreen::screens(mtm);
        let alto_principal = alto_principal(mtm);
        let medidas = pantallas.iter().map(|p| {
            let (marco, libre) = (p.frame(), p.visibleFrame());
            let arriba = marco.origin.y + marco.size.height;
            let zona = Zona {
                x: marco.origin.x,
                y: alto_principal - arriba,
                ancho: marco.size.width,
                alto: marco.size.height,
            };
            let barra = (arriba - libre.origin.y - libre.size.height).max(p.safeAreaInsets().top);
            // Lo que queda entre los dos trozos de barra que deja a sus lados.
            let muesca = (p.safeAreaInsets().top > 0.0).then(|| {
                marco.size.width
                    - p.auxiliaryTopLeftArea().size.width
                    - p.auxiliaryTopRightArea().size.width
            });
            (zona, barra, muesca)
        });
        let integrada = integrada();
        let mut principal = None;
        for (zona, barra, muesca) in medidas {
            if integrada.is_some_and(|i| zona.contiene(i.x, i.y)) {
                return Some((zona, barra, muesca));
            }
            principal = principal.or(Some((zona, barra, muesca)));
        }
        principal
    }

    /// Centro de la pantalla integrada, si está encendida.
    fn integrada() -> Option<Punto> {
        use objc2_core_graphics::{CGDisplayBounds, CGDisplayIsBuiltin, CGGetActiveDisplayList};
        let mut ids = [0u32; 16];
        let mut cuantas = 0u32;
        // SAFETY: caben `ids.len()` pantallas y se leen solo las que dice que ha escrito.
        unsafe { CGGetActiveDisplayList(ids.len() as u32, ids.as_mut_ptr(), &mut cuantas) };
        let id = *ids[..cuantas as usize]
            .iter()
            .find(|id| CGDisplayIsBuiltin(**id))?;
        let marco = CGDisplayBounds(id);
        Some(Punto {
            x: marco.origin.x + marco.size.width / 2.0,
            y: marco.origin.y + marco.size.height / 2.0,
        })
    }

    /// La lleva a `zona`. Abrirse es cosa de la ventana (Aviso.tsx).
    pub fn ensenar(zona: Zona) {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        otra_vez();
        con_panel(|panel| {
            panel.setFrame_display(rect(zona, mtm), true);
            panel.setIgnoresMouseEvents(false);
            // orderFront a secas no basta (Halo no está activa) y show() daría el foco.
            panel.orderFrontRegardless();
        });
    }

    /// Deja de recibir clics ya, y se quita cuando la isla se ha recogido.
    pub fn esconder() {
        let vez = otra_vez();
        con_panel(|panel| panel.setIgnoresMouseEvents(true));
        if let Ok(cuando) = dispatch2::DispatchTime::try_from(RECOGERSE) {
            let _ = dispatch2::DispatchQueue::main().after(cuando, move || {
                if VEZ.with(Cell::get) == vez {
                    con_panel(|panel| panel.orderOut(None));
                }
            });
        }
    }

    /// Dónde está el ratón. Se puede preguntar desde cualquier hilo.
    pub fn raton() -> Punto {
        let p = NSEvent::mouseLocation();
        // El alto de la pantalla principal, sin pasar por NSScreen (que pide el hilo principal).
        let alto = objc2_core_graphics::CGDisplayBounds(objc2_core_graphics::CGMainDisplayID())
            .size
            .height;
        Punto {
            x: p.x,
            y: alto - p.y,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn aviso(id: &str, hora: &str) -> Aviso {
        Aviso {
            item_id: id.to_owned(),
            titulo: id.to_owned(),
            cuando: String::new(),
            importante: false,
            insistente: false,
            momento: DateTime::parse_from_rfc3339(&format!("2026-12-10T{hora}:00Z"))
                .unwrap()
                .with_timezone(&Utc),
        }
    }
    fn insistente(id: &str, hora: &str) -> Aviso {
        Aviso {
            insistente: true,
            ..aviso(id, hora)
        }
    }
    fn ids(cola: &Cola) -> Vec<&str> {
        cola.avisos.iter().map(|a| a.item_id.as_str()).collect()
    }
    fn vigentes(avisos: &[Aviso]) -> HashMap<String, Aviso> {
        avisos
            .iter()
            .map(|a| (a.item_id.clone(), a.clone()))
            .collect()
    }

    #[test]
    fn sale_centrada_arriba_y_no_tapa_el_panel() {
        // El portátil, a la derecha y más abajo que la pantalla principal.
        let mac = Zona {
            x: 2560.0,
            y: 400.0,
            ancho: 1512.0,
            alto: 982.0,
        };
        let panel = |x, y| Zona {
            x,
            y,
            ancho: 360.0,
            alto: 480.0,
        };
        let esta = |muesca, panel| {
            let (z, f) = sitio(mac, 33.0, muesca, panel);
            (z.x, z.y, z.alto, f.muesca)
        };
        // Sin muesca, flota bajo la barra.
        let flota = |y| (3136.0, y, 130.0, None);
        assert_eq!(esta(None, None), flota(439.0));
        assert_eq!(esta(None, Some(panel(3300.0, 433.0))), flota(919.0)); // la pisa
        assert_eq!(esta(None, Some(panel(3600.0, 433.0))), flota(439.0)); // al lado
        assert_eq!(esta(None, Some(panel(800.0, 24.0))), flota(439.0)); // en la otra

        // Con ella, pegada al borde de la pantalla, salvo que el panel esté en medio.
        let muesca = Some(185.0);
        assert_eq!(esta(muesca, None), (3136.0, 400.0, 131.0, muesca));
        assert_eq!(
            esta(muesca, Some(panel(3600.0, 433.0))),
            (3136.0, 400.0, 131.0, muesca)
        );
        assert_eq!(esta(muesca, Some(panel(3300.0, 433.0))), flota(919.0));
    }

    #[test]
    fn se_ve_el_mas_antiguo_y_cuantos_esperan() {
        let mut cola = Cola::default();
        assert_eq!(cola.vista().aviso, None);
        for id in ["a", "b", "c"] {
            cola.poner(aviso(id, "10:00"), false);
        }
        assert_eq!(cola.vista().aviso.unwrap().item_id, "a");
        assert_eq!(cola.vista().mas, 2);
        cola.dejar(|a| a.item_id != "a");
        assert_eq!(cola.vista().aviso.unwrap().item_id, "b");
        assert_eq!(cola.vista().mas, 1);
    }

    #[test]
    fn el_mismo_elemento_se_sustituye_en_su_sitio() {
        let mut cola = Cola::default();
        cola.poner(aviso("a", "09:30"), false);
        cola.poner(aviso("b", "09:40"), false);
        cola.avanzar(Duration::from_secs(15));
        cola.poner(aviso("a", "10:00"), false);
        assert_eq!(ids(&cola), ["a", "b"]);
        // Y vuelve a tener sus 20 s enteros.
        cola.avanzar(Duration::from_secs(15));
        assert_eq!(ids(&cola), ["a", "b"]);
    }

    #[test]
    fn lo_normal_se_retira_y_el_siguiente_empieza_de_cero() {
        let mut cola = Cola::default();
        cola.poner(aviso("a", "10:00"), false);
        cola.poner(aviso("b", "10:00"), false);
        cola.avanzar(Duration::from_secs(19));
        assert_eq!(ids(&cola), ["a", "b"]);
        cola.avanzar(Duration::from_secs(1));
        assert_eq!(ids(&cola), ["b"]);
        cola.avanzar(Duration::from_secs(19));
        assert_eq!(ids(&cola), ["b"]);
        cola.avanzar(Duration::from_secs(1));
        assert!(cola.avisos.is_empty());
        cola.avanzar(Duration::from_secs(1)); // sin nada, nada
    }

    #[test]
    fn lo_insistente_se_queda() {
        let mut cola = Cola::default();
        cola.poner(insistente("a", "10:00"), false);
        cola.avanzar(Duration::from_secs(3600));
        assert_eq!(ids(&cola), ["a"]);
    }

    #[test]
    fn lo_insistente_no_tapa_lo_nuevo() {
        let mut cola = Cola::default();
        cola.poner(insistente("viejo", "09:00"), false);
        cola.poner(aviso("a", "10:00"), false);
        cola.poner(aviso("b", "10:00"), false);
        cola.poner(insistente("otro", "10:00"), false);
        assert_eq!(ids(&cola), ["a", "b", "viejo", "otro"]);
        // Lo normal pasa y lo insistente vuelve a verse.
        cola.avanzar(A_LA_VISTA);
        cola.avanzar(A_LA_VISTA);
        assert_eq!(ids(&cola), ["viejo", "otro"]);
    }

    #[test]
    fn el_preaviso_que_pasa_a_insistir_deja_pasar() {
        let mut cola = Cola::default();
        cola.poner(aviso("a", "09:59"), false);
        cola.poner(aviso("b", "09:59"), false);
        cola.poner(insistente("a", "10:00"), false);
        assert_eq!(ids(&cola), ["b", "a"]);
    }

    #[test]
    fn con_el_raton_encima_no_cambia_lo_que_se_ve() {
        let mut cola = Cola::default();
        cola.poner(insistente("viejo", "09:00"), true);
        cola.poner(aviso("a", "10:00"), true);
        assert_eq!(ids(&cola), ["viejo", "a"]);
    }

    #[test]
    fn se_va_lo_hecho_lo_pospuesto_y_lo_movido() {
        let mut cola = Cola::default();
        for id in ["hecho", "movido", "igual"] {
            cola.poner(aviso(id, "10:00"), false);
        }
        let mut igual = aviso("igual", "10:00");
        igual.titulo = "título nuevo".to_owned();
        cola.conciliar(&vigentes(&[aviso("movido", "10:30"), igual]));
        assert_eq!(ids(&cola), ["igual"]);
        assert_eq!(cola.avisos[0].titulo, "título nuevo");
    }

    #[test]
    fn el_de_prueba_no_se_va_al_conciliar() {
        let mut cola = Cola::default();
        cola.poner(aviso(avisos::PRUEBA, "10:00"), false);
        cola.poner(aviso("hecho", "10:00"), false);
        cola.conciliar(&HashMap::new());
        assert_eq!(ids(&cola), [avisos::PRUEBA]);
    }
}

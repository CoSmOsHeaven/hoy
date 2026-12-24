import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { AnimatePresence, motion } from "motion/react-sync";
import { OPCIONES_POR_DEFECTO, type Hora, type Opciones } from "../core/opciones";
import { masTardeHoy } from "../core/posponer";
import { repo } from "../data/repo";
import type { AccionDeAviso } from "./accionesDeAvisos";

/** Lo que manda src-tauri/src/tarjeta.rs: el primer aviso y cuántos esperan detrás. */
interface Tarjeta {
  aviso: { item_id: string; titulo: string; cuando: string; importante: boolean; insistente: boolean } | null;
  mas: number;
}

/** De dónde sale: pegada a la muesca de la pantalla o, sin ella, flotando bajo la barra. */
interface Forma {
  muesca: number | null;
  cabecera: number;
}

// Con el hueco que le deja tarjeta.rs y las medidas de estilos.css.
const ANCHO = 340;
/** Con un título de una línea. El alto de verdad se mide: crece con dos y encoge al responder. */
const ALTO = 103;
/** Lo que se queda a la vista lo respondido. */
const DECIRLO_MS = 800;

const ABRIRSE = { type: "spring", visualDuration: 0.34, bounce: 0.16 } as const;
const RECOGERSE = { duration: 0.24, ease: [0.4, 0, 0.2, 1] } as const;

const hora = ({ h, m }: Hora) => `${h}:${String(m).padStart(2, "0")}`;

function loRespondido(accion: AccionDeAviso, opciones: Opciones): string {
  switch (accion) {
    case "posponer":
      return "En 10 minutos";
    case "tarde":
      return `Hoy, ${hora(opciones.horaTarde)}`;
    case "noche":
      return `Hoy, ${hora(opciones.horaNoche)}`;
    case "manana":
      return `Mañana, ${hora(opciones.horaManana)}`;
    default:
      return "Hecho";
  }
}

/**
 * El aviso propio: una isla negra que crece desde la muesca. Vive en un panel que nunca recibe
 * el foco: no hay teclado ni `focus`, solo clics, y la app en la que estés ni se entera. Rust
 * decide cuándo sale y cuándo se va; aquí se abre y se recoge.
 */
export default function Aviso() {
  const [{ aviso, mas }, setTarjeta] = useState<Tarjeta>({ aviso: null, mas: 0 });
  const [forma, setForma] = useState<Forma | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [alto, setAlto] = useState(ALTO);
  const [parada, setParada] = useState(false);
  const [respuesta, setRespuesta] = useState<AccionDeAviso | null>(null);
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_POR_DEFECTO);
  const [ahora, setAhora] = useState(() => new Date());
  /** Mientras se dice lo respondido, lo que llega espera. */
  const diciendo = useRef<number | null>(null);
  const enEspera = useRef<Tarjeta | null>(null);

  const medir = useCallback((contenido: HTMLDivElement | null) => {
    if (!contenido) return;
    const observador = new ResizeObserver(() => setAlto(contenido.offsetHeight));
    observador.observe(contenido);
    return () => observador.disconnect();
  }, []);

  const pintar = (nueva: Tarjeta) => {
    if (diciendo.current !== null) {
      enEspera.current = nueva;
      return;
    }
    setAhora(new Date());
    repo.opciones.leer().then(setOpciones, () => {});
    setAbierta(nueva.aviso !== null);
    // Al irse, se queda pintado mientras se recoge.
    if (nueva.aviso) {
      setTarjeta(nueva);
      setRespuesta(null);
    }
  };

  useEffect(() => {
    const ventana = getCurrentWebviewWindow();
    const escuchas = [
      ventana.listen<Tarjeta>("tarjeta", ({ payload }) => pintar(payload)),
      ventana.listen<Forma>("tarjeta-forma", ({ payload }) => setForma(payload)),
      ventana.listen<boolean>("tarjeta-parada", ({ payload }) => setParada(payload)),
    ];
    // Al arrancar, un aviso puede haber salido antes de que esto escuchara.
    Promise.all(escuchas)
      .then(async () => {
        const suForma = await invoke<Forma | null>("tarjeta_forma");
        if (suForma) setForma(suForma);
        pintar(await invoke<Tarjeta>("tarjeta_actual"));
      })
      .catch(() => {});
    // "Esta tarde" caduca aunque el aviso siga ahí.
    const reloj = window.setInterval(() => setAhora(new Date()), 30_000);
    return () => {
      clearInterval(reloj);
      if (diciendo.current !== null) clearTimeout(diciendo.current);
      diciendo.current = null;
      for (const dejar of escuchas) dejar.then((fn) => fn());
    };
  }, []);

  if (!aviso || !forma) return <></>;

  const responder = (accion: AccionDeAviso) => {
    if (diciendo.current !== null) return;
    if (accion !== "abrir") {
      setRespuesta(accion);
      diciendo.current = window.setTimeout(() => {
        diciendo.current = null;
        const siguiente = enEspera.current;
        enEspera.current = null;
        if (siguiente) pintar(siguiente);
        else setRespuesta(null);
      }, DECIRLO_MS);
    }
    // Se guarda ya: decirlo es solo adorno.
    invoke("responder_aviso", { itemId: aviso.item_id, accion }).catch(() => {});
  };

  const luego = masTardeHoy(ahora, opciones);
  const marca = aviso.insistente ? "Insistente" : aviso.importante ? "Importante" : null;
  // "Hoy, 17:30", "En 30 min · 10:00", "Mañana, 10:00": junto a la muesca solo cabe la hora, y
  // lo demás va con el título. Que es hoy se da por hecho.
  const partes = aviso.cuando.split(/ · |, /);
  const falta = partes.length > 1 && partes[0] !== "Hoy" ? partes[0] : null;
  // Si no cabe todo, la marca se queda en el color.
  const detalle = respuesta ? loRespondido(respuesta, opciones) : (falta ?? marca);

  const { muesca, cabecera } = forma;
  const recogida =
    muesca === null
      ? { width: 150, height: cabecera, opacity: 0, y: -10 }
      : { width: muesca, height: cabecera, opacity: 1, y: 0 };
  const radio = abierta ? 22 : muesca === null ? 17 : 10;

  return (
    <motion.main
      className={marca ? "isla importante" : "isla"}
      initial={recogida}
      animate={abierta ? { width: ANCHO, height: alto, opacity: 1, y: 0 } : recogida}
      transition={abierta ? ABRIRSE : RECOGERSE}
    >
      {muesca !== null && (
        <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: abierta ? 1 : 0 }} transition={{ duration: 0.12 }}>
          <i className="isla-curva izquierda" />
          <i className="isla-curva derecha" />
        </motion.div>
      )}
      <motion.div
        className="isla-fondo"
        initial={false}
        animate={{
          borderTopLeftRadius: muesca === null ? radio : 0,
          borderTopRightRadius: muesca === null ? radio : 0,
          borderBottomLeftRadius: radio,
          borderBottomRightRadius: radio,
        }}
        transition={RECOGERSE}
      >
        <AnimatePresence mode="wait">
          {abierta && (
            <motion.div
              key={`${aviso.item_id} ${aviso.cuando}`}
              className="isla-contenido"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2, delay: 0.1 } }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <div ref={medir}>
                <div className="isla-cabecera" style={{ height: cabecera }}>
                  <Anillo hecho={respuesta === "hecho"} insistente={aviso.insistente} parada={parada || respuesta !== null} />
                  <span>{partes[partes.length - 1]}</span>
                </div>
                <button className="isla-texto" title="Abrir en Halo" onClick={() => responder("abrir")}>
                  <span className="isla-titulo">{aviso.titulo}</span>
                  {detalle && <span className={respuesta || falta ? "isla-detalle" : "isla-detalle marca"}>{detalle}</span>}
                  {!respuesta && mas > 0 && (
                    <span className="isla-detalle" title={`Y ${mas} más`}>
                      +{mas}
                    </span>
                  )}
                </button>
                {!respuesta && (
                  <div className="isla-botones">
                    <button className="principal" onClick={() => responder("hecho")}>
                      Hecho
                    </button>
                    <button onClick={() => responder("posponer")}>+10 min</button>
                    {luego && <button onClick={() => responder(luego)}>{luego === "tarde" ? "Esta tarde" : "Esta noche"}</button>}
                    <button onClick={() => responder("manana")}>Mañana</button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.main>
  );
}

/** El anillo de Halo: se vacía con el tiempo que le queda al aviso, y Hecho lo llena. */
function Anillo({ hecho, insistente, parada }: { hecho: boolean; insistente: boolean; parada: boolean }) {
  const ritmo = insistente ? "arco insistir" : parada ? "arco vaciar parada" : "arco vaciar";
  return (
    <svg className="isla-anillo" viewBox="0 0 20 20" aria-hidden>
      <circle className="pista" cx="10" cy="10" r="8" />
      {hecho ? (
        <>
          <circle className="hecho" cx="10" cy="10" r="8" />
          <path className="tic" d="M6.4 10.3l2.5 2.5 4.7-5.2" />
        </>
      ) : (
        <circle className={ritmo} cx="10" cy="10" r="8" pathLength={1} transform="rotate(-90 10 10)" />
      )}
    </svg>
  );
}

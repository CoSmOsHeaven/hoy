import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { AnimatePresence, motion } from "motion/react-sync";
import { OPCIONES_POR_DEFECTO, type Opciones } from "../core/opciones";
import { masTardeHoy } from "../core/posponer";
import { repo } from "../data/repo";
import type { AccionDeAviso } from "./accionesDeAvisos";
import { IconoImportante } from "./iconos";

/** Lo que manda src-tauri/src/tarjeta.rs: el aviso más antiguo y cuántos esperan detrás. */
interface Tarjeta {
  aviso: { item_id: string; titulo: string; cuando: string; importante: boolean; insistente: boolean } | null;
  mas: number;
}

/**
 * El aviso propio. Vive en un panel que nunca recibe el foco: no hay teclado ni `focus`, solo
 * clics, y la app en la que estés ni se entera. Rust decide cuándo sale y cuándo se va.
 */
export default function Aviso() {
  const [{ aviso, mas }, setTarjeta] = useState<Tarjeta>({ aviso: null, mas: 0 });
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_POR_DEFECTO);
  const [ahora, setAhora] = useState(() => new Date());

  useEffect(() => {
    const pintar = (nueva: Tarjeta) => {
      setAhora(new Date());
      repo.opciones.leer().then(setOpciones, () => {});
      // Al irse, se queda pintado mientras el panel se funde.
      if (nueva.aviso) setTarjeta(nueva);
    };
    const dejar = getCurrentWebviewWindow().listen<Tarjeta>("tarjeta", ({ payload }) => pintar(payload));
    // Al arrancar, un aviso puede haber salido antes de que esto escuchara.
    dejar.then(() => invoke<Tarjeta>("tarjeta_actual")).then(pintar, () => {});
    // "Esta tarde" caduca aunque el aviso siga ahí.
    const reloj = window.setInterval(() => setAhora(new Date()), 30_000);
    return () => {
      clearInterval(reloj);
      dejar.then((fn) => fn());
    };
  }, []);

  if (!aviso) return <main className="tarjeta" />;

  const responder = (accion: AccionDeAviso) => invoke("responder_aviso", { itemId: aviso.item_id, accion });
  const luego = masTardeHoy(ahora, opciones);
  const tono = aviso.importante || aviso.insistente ? "importante" : "tiempo";

  return (
    <main className={`tarjeta ${tono}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={aviso.item_id}
          className="tarjeta-contenido"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.18 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
        >
          {/* La luz que baja del icono y se abre en tarjeta. */}
          <motion.i
            className="tarjeta-luz"
            aria-hidden
            initial={{ scale: 0.15, opacity: 1 }}
            animate={{ scale: 1, opacity: 0.55 }}
            transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          />
          <button className="tarjeta-texto" title="Abrir en Halo" onClick={() => responder("abrir")}>
            <span className="tarjeta-titulo">{aviso.titulo}</span>
            <span className="tarjeta-cuando">
              {aviso.cuando}
              {(aviso.importante || aviso.insistente) && (
                <span className="tarjeta-marca">
                  <IconoImportante /> {aviso.insistente ? "Insistente" : "Importante"}
                </span>
              )}
              {mas > 0 && <span className="tarjeta-mas">y {mas} más</span>}
            </span>
          </button>
          <div className="tarjeta-botones">
            <button className="principal" onClick={() => responder("hecho")}>
              Hecho
            </button>
            <button onClick={() => responder("posponer")}>+10 min</button>
            {luego && <button onClick={() => responder(luego)}>{luego === "tarde" ? "Esta tarde" : "Esta noche"}</button>}
            <button onClick={() => responder("manana")}>Mañana</button>
          </div>
        </motion.div>
      </AnimatePresence>
    </main>
  );
}

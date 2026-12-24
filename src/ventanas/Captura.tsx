import { useCallback, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion } from "motion/react-sync";
import { interpretar } from "../core/lenguaje";
import { OPCIONES_POR_DEFECTO, type Opciones } from "../core/opciones";
import { limpiarNotas } from "../core/notas";
import { responder } from "../core/respuesta";
import { repo } from "../data/repo";
import Anillo, { type Tono } from "./Anillo";
import CampoIluminado from "./CampoIluminado";
import { ENTRADA_VENTANA, useApertura } from "./useApertura";

const REBOTE = { type: "spring", stiffness: 700, damping: 28 } as const;

export default function Captura() {
  const input = useRef<HTMLInputElement>(null);
  const anillo = useRef<SVGSVGElement>(null);
  const campoNotas = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState("");
  /** Tab abre un campo de notas debajo (la ventana crece). */
  const [conNotas, setConNotas] = useState(false);
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardadas, setGuardadas] = useState(0);
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_POR_DEFECTO);

  // La ventana se crea oculta al arrancar: al mostrarse, se limpia y se da el foco al campo.
  const alAbrir = useCallback(() => {
    setTexto("");
    setNotas("");
    setConNotas(false); // Rust ya la abre en su tamaño normal
    setError(null);
    setGuardadas(0);
    input.current?.focus();
    // La hora de "esta tarde" sale de las opciones: se releen cada vez que se abre.
    repo.opciones.leer().then(setOpciones, () => {});
  }, []);
  const apertura = useApertura(alAbrir);

  // Lo entendido, en vivo. Se recalcula con cada tecla: chrono es instantáneo.
  const entendido = useMemo(
    () => (texto.trim() ? interpretar(texto, new Date(), opciones) : null),
    [texto, opciones],
  );

  async function guardar(seguir: boolean) {
    if (!entendido) return;
    const { title, due_at, has_time, important, insistent, rrule, remind_before_min } = entendido;
    const salida = anillo.current?.getBoundingClientRect();
    try {
      await repo.items.crear({ title, due_at, has_time, important, insistent, rrule, remind_before_min, notes: limpiarNotas(notas) });
      setTexto("");
      setNotas("");
      setError(null);
      // El anillo sale volando antes de cerrar, sin esperar a que llegue (y si falla, no pasa nada).
      if (salida) {
        const centro = { x: salida.left + salida.width / 2, y: salida.top + salida.height / 2 };
        await invoke("volar_al_icono", { ...centro, tono }).catch(() => {});
      }
      if (seguir) setGuardadas((n) => n + 1);
      else await invoke("cerrar_captura");
    } catch (e) {
      setError(String(e));
    }
  }

  const respuesta = entendido ? responder(entendido, new Date()) : [];
  const tono: Tono = entendido?.important ? "importante" : entendido?.due_at ? "tiempo" : "neutro";

  function abrirNotas(abrir: boolean) {
    setConNotas(abrir);
    invoke("ajustar_captura", { conNotas: abrir });
    if (abrir) requestAnimationFrame(() => campoNotas.current?.focus());
    else input.current?.focus();
  }

  return (
    <motion.main
      className={conNotas ? "captura con-notas" : "captura"}
      data-tauri-drag-region
      variants={ENTRADA_VENTANA}
      initial="oculta"
      animate={apertura}
    >
      <div className="captura-fila">
        <Anillo ref={anillo} tono={tono} cerrado={!!entendido?.due_at} />
        <CampoIluminado
          refInput={input}
          value={texto}
          tramos={entendido?.tramos ?? []}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") invoke("cerrar_captura");
            if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              abrirNotas(true);
            }
            if (e.key === "Enter") {
              e.preventDefault();
              guardar(e.metaKey);
            }
          }}
          placeholder="Captura algo…"
          autoFocus
          spellCheck={false}
        />
        {error ? (
          <span className="captura-aviso error" title={error}>
            No se pudo guardar
          </span>
        ) : guardadas > 0 ? (
          <motion.span
            key={guardadas}
            className="captura-aviso"
            initial={{ scale: 1.5, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={REBOTE}
          >
            ✓ {guardadas}
          </motion.span>
        ) : null}
      </div>

      <div className="previsualizacion">
        {/* La clave es el texto: solo se funde la parte que cambia, no la línea entera. */}
        {respuesta.map((parte, i) => (
          <motion.span
            key={parte}
            className={i === 0 ? "respuesta principal" : "respuesta"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.18 }}
          >
            {parte}
          </motion.span>
        ))}
        {/* Pista: las notas no se ven hasta pulsar Tab. */}
        <AnimatePresence>
          {entendido && !conNotas && (
            <motion.span
              key="pista"
              className="captura-pista"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.4 } }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <kbd>Tab</kbd> notas
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {conNotas && (
        <motion.textarea
          ref={campoNotas}
          className="captura-notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Notas… (Markdown). ⌘↩ guarda · ⇧Tab vuelve al título"
          spellCheck={false}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          onKeyDown={(e) => {
            if (e.key === "Escape") invoke("cerrar_captura");
            if (e.key === "Tab" && e.shiftKey) {
              e.preventDefault();
              if (!limpiarNotas(notas)) abrirNotas(false);
              else input.current?.focus();
            }
            if (e.key === "Enter" && e.metaKey) {
              e.preventDefault();
              guardar(false);
            }
          }}
        />
      )}
    </motion.main>
  );
}

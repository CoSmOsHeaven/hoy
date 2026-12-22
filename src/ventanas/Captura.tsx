import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion } from "motion/react-sync";
import { describirCuando } from "../core/formato";
import { interpretar } from "../core/lenguaje";
import { OPCIONES_POR_DEFECTO, type Opciones } from "../core/opciones";
import { limpiarNotas } from "../core/notas";
import { repo } from "../data/repo";
import { IconoBandeja, IconoCalendario, IconoImportante, IconoInsistente, IconoReloj, IconoRepetir } from "./iconos";
import { deRrule, describirRepeticion } from "../core/repeticion";
import CampoIluminado from "./CampoIluminado";
import { ENTRADA_VENTANA, useApertura } from "./useApertura";

const REBOTE = { type: "spring", stiffness: 700, damping: 28 } as const;

export default function Captura() {
  const input = useRef<HTMLInputElement>(null);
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
    const { title, due_at, has_time, important, insistent, rrule } = entendido;
    try {
      await repo.items.crear({ title, due_at, has_time, important, insistent, rrule, notes: limpiarNotas(notas) });
      setTexto("");
      setNotas("");
      setError(null);
      // La luz sale antes de cerrar, pero no se espera a que llegue (y si falla, no pasa nada).
      await invoke("volar_al_icono").catch(() => {});
      if (seguir) setGuardadas((n) => n + 1);
      else await invoke("cerrar_captura");
    } catch (e) {
      setError(String(e));
    }
  }

  // Etiquetas de lo entendido. La clave es su texto: si cambia, la etiqueta vuelve a entrar.
  const etiquetas: { clave: string; icono: ReactNode; texto: string; clase?: string }[] = [];
  if (entendido) {
    if (entendido.due_at) {
      const cuando = describirCuando(entendido.due_at, entendido.has_time, new Date());
      const icono = entendido.has_time ? <IconoReloj /> : <IconoCalendario />;
      etiquetas.push({ clave: "cuando-" + cuando, icono, texto: cuando });
    } else {
      etiquetas.push({ clave: "sin-fecha", icono: <IconoBandeja />, texto: "Sin fecha" });
    }
    const regla = entendido.rrule ? deRrule(entendido.rrule) : null;
    if (regla) {
      const texto = describirRepeticion(regla);
      etiquetas.push({ clave: "repite-" + texto, icono: <IconoRepetir />, texto });
    }
    if (entendido.insistent) {
      etiquetas.push({ clave: "insistente", icono: <IconoInsistente />, texto: "Insistente", clase: "acento" });
    } else if (entendido.important) {
      etiquetas.push({ clave: "importante", icono: <IconoImportante />, texto: "Importante", clase: "acento" });
    }
  }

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
        <AnimatePresence initial={false}>
          {entendido && (
            <motion.span
              key="titulo"
              className="previsualizacion-titulo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {entendido.title}
            </motion.span>
          )}
        </AnimatePresence>
        <AnimatePresence mode="popLayout" initial={false}>
          {etiquetas.map((e) => (
            <motion.span
              key={e.clave}
              layout
              className={e.clase ? `chip ${e.clase}` : "chip"}
              initial={{ opacity: 0, scale: 0.7, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.12 } }}
              transition={REBOTE}
            >
              {e.icono}
              {e.texto}
            </motion.span>
          ))}
        </AnimatePresence>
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

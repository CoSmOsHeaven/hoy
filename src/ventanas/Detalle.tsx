import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react-sync";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Item } from "../core/item";
import { describirCuando, describirPreaviso, horaLocal } from "../core/formato";
import { alternarCasilla, limpiarNotas } from "../core/notas";
import { deRrule, describirRepeticion } from "../core/repeticion";
import type { Movimiento } from "../core/posponer";
import { repo } from "../data/repo";
import Mover from "./Mover";
import { IconoCalendario, IconoCampana, IconoImportante, IconoRepetir, IconoReloj } from "./iconos";

/** Tras dejar de escribir, se guarda a este ritmo (y siempre al salir). */
const MS_AUTOGUARDADO = 500;

/**
 * Detalle de un elemento dentro del panel: título y notas en Markdown.
 * Las notas se ven con formato; un clic (o Enter) las edita, y Esc vuelve a verlas.
 */
interface Props {
  item: Item;
  ahora: Date;
  alCerrar: () => void;
  alMover: (movimiento: Movimiento) => void;
  /** Tab/⇧Tab (paso 1/-1) o ⌘1–3 (índice): cambian de pestaña, como en la lista. */
  alCambiarPestaña: (cambio: { paso: number } | { indice: number }) => void;
}

export default function Detalle({ item, ahora, alCerrar, alMover, alCambiarPestaña }: Props) {
  const [titulo, setTitulo] = useState(item.title);
  const [notas, setNotas] = useState(item.notes ?? "");
  const [editando, setEditando] = useState(!item.notes);
  /** Clic en la fecha: se cambia escribiendo, como con R en la lista. */
  const [moviendo, setMoviendo] = useState(false);
  const refTitulo = useRef<HTMLInputElement>(null);
  const refNotas = useRef<HTMLTextAreaElement>(null);
  // Lo último guardado, para no escribir si no cambió nada.
  const guardado = useRef({ title: item.title, notes: item.notes });

  const guardar = (campos: { title?: string; notes?: string }) => {
    const title = campos.title !== undefined ? campos.title.trim() || guardado.current.title : undefined;
    const notes = campos.notes !== undefined ? limpiarNotas(campos.notes) : undefined;
    const cambios: Partial<Pick<Item, "title" | "notes">> = {};
    if (title !== undefined && title !== guardado.current.title) cambios.title = title;
    if (notes !== undefined && notes !== guardado.current.notes) cambios.notes = notes;
    if (Object.keys(cambios).length === 0) return;
    guardado.current = { ...guardado.current, ...cambios };
    repo.items.editar(item.id, cambios);
  };

  // Autoguardado mientras se escribe.
  useEffect(() => {
    const t = window.setTimeout(() => guardar({ title: titulo, notes: notas }), MS_AUTOGUARDADO);
    return () => clearTimeout(t);
  });

  // Al salir del detalle, lo que quede pendiente se guarda.
  const ultimo = useRef({ titulo, notas });
  ultimo.current = { titulo, notas };
  useEffect(() => () => guardar({ title: ultimo.current.titulo, notes: ultimo.current.notas }), []);

  useEffect(() => {
    if (editando) refNotas.current?.focus();
  }, [editando]);

  function alPulsar(e: React.KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Tab" && !e.metaKey) {
      e.preventDefault();
      alCambiarPestaña({ paso: e.shiftKey ? -1 : 1 });
    } else if (e.metaKey && ["1", "2", "3"].includes(e.key)) {
      e.preventDefault();
      alCambiarPestaña({ indice: Number(e.key) - 1 });
    } else if (e.key === "Escape") {
      e.preventDefault();
      const enNotas = document.activeElement === refNotas.current;
      if (enNotas && limpiarNotas(notas)) setEditando(false);
      else alCerrar();
    } else if (e.key === "Enter" && e.metaKey) {
      e.preventDefault();
      alCerrar();
    } else if (e.key === "Enter" && e.target === refTitulo.current) {
      e.preventDefault();
      setEditando(true);
      refNotas.current?.focus();
    } else if (e.key === "Enter" && e.target === e.currentTarget && !editando) {
      e.preventDefault();
      setEditando(true);
    }
  }

  // Markdown: los enlaces van al navegador; las casillas se pueden marcar.
  const componentes: Components = {
    a: ({ href, children }) => (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (href) openUrl(href);
        }}
      >
        {children}
      </a>
    ),
    li: ({ node, children, className }) => (
      <li
        className={className}
        onClick={(e) => {
          const casilla = (e.target as HTMLElement).closest("input[type=checkbox]");
          const inicio = node?.position?.start.offset;
          if (!casilla || inicio === undefined) return;
          e.stopPropagation();
          setNotas((n) => alternarCasilla(n, inicio));
        }}
      >
        {children}
      </li>
    ),
    input: (props) => <input {...props} disabled={false} readOnly tabIndex={-1} />,
  };

  const regla = item.rrule ? deRrule(item.rrule) : null;

  return (
    <motion.section
      className="detalle"
      tabIndex={-1}
      onKeyDown={alPulsar}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0, transition: { duration: 0.18, ease: "easeOut" } }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.1 } }}
      ref={(el) => {
        // Sin notas se empieza escribiendo; con notas, el foco va al detalle (Enter las edita).
        if (el && !editando && !el.contains(document.activeElement)) el.focus();
      }}
    >
      <input
        ref={refTitulo}
        className="detalle-titulo"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        spellCheck={false}
      />

      <p className="detalle-meta">
        <button
          className="detalle-fecha"
          title="Cambiar la fecha"
          tabIndex={-1}
          disabled={item.completed_at !== null}
          onClick={() => setMoviendo((m) => !m)}
        >
          {item.due_at && item.has_time ? <IconoReloj /> : <IconoCalendario />}{" "}
          {item.due_at ? describirCuando(item.due_at, item.has_time, ahora) : "Sin fecha"}
        </button>
        {item.remind_before_min !== null && item.has_time && !item.completed_at && (
          <span title="Avisa también antes de su hora. Se cambia escribiendo en la fecha: «avisa 10 min antes» o «sin preaviso».">
            <IconoCampana /> {describirPreaviso(item.remind_before_min)}
          </span>
        )}
        {regla && (
          <span>
            <IconoRepetir /> {describirRepeticion(regla)}
          </span>
        )}
        {item.important && (
          <span className="acento">
            <IconoImportante /> {item.insistent ? "Insistente" : "Importante"}
          </span>
        )}
        {item.completed_at && <span>Hecha a las {horaLocal(item.completed_at)}</span>}
      </p>

      {moviendo && (
        <Mover
          item={item}
          alMover={(movimiento) => {
            setMoviendo(false);
            alMover(movimiento);
          }}
          alCancelar={() => setMoviendo(false)}
        />
      )}

      {editando ? (
        <textarea
          ref={refNotas}
          className="detalle-notas editando"
          value={notas}
          placeholder="Notas… Admite Markdown: **negrita**, listas, - [ ] casillas, enlaces."
          onChange={(e) => setNotas(e.target.value)}
          onBlur={() => limpiarNotas(notas) && setEditando(false)}
        />
      ) : (
        <div className="detalle-notas markdown" onClick={() => setEditando(true)} title="Clic para editar">
          <Markdown remarkPlugins={[remarkGfm]} components={componentes}>
            {notas}
          </Markdown>
        </div>
      )}
    </motion.section>
  );
}

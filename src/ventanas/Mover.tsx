import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../core/item";
import { interpretar } from "../core/lenguaje";
import { OPCIONES_POR_DEFECTO, type Opciones } from "../core/opciones";
import { mover, type Movimiento } from "../core/posponer";
import { repo } from "../data/repo";
import CampoIluminado from "./CampoIluminado";
import { IconoCalendario } from "./iconos";

interface Props {
  item: Item;
  alMover: (movimiento: Movimiento) => void;
  alCancelar: () => void;
}

/** Cambiar la fecha escribiendo, con el mismo lenguaje que la captura. Enter mueve, Esc cancela. */
export default function Mover({ item, alMover, alCancelar }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_POR_DEFECTO);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    caja.current?.scrollIntoView({ block: "nearest" });
    repo.opciones.leer().then(setOpciones, () => {});
  }, []);

  const tramos = useMemo(() => (texto.trim() ? interpretar(texto, new Date(), opciones).tramos : []), [texto, opciones]);
  const movimiento = useMemo(() => mover(item, texto, new Date(), opciones), [item, texto, opciones]);

  return (
    <div
      ref={caja}
      className="mover"
      // Dentro del campo mandan el ratón y las teclas de escribir, no los de la fila.
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && !texto.trim())) {
          e.preventDefault();
          alCancelar();
        } else if (e.key === "Enter") {
          e.preventDefault();
          // Se recalcula al aceptar: "en 20 min" cuenta desde ahora, no desde que se escribió.
          const final = mover(item, texto, new Date(), opciones);
          if (final) alMover(final);
        } else if (e.key === "Tab") {
          e.preventDefault();
        }
      }}
    >
      <div className="mover-campo">
        <IconoCalendario />
        <CampoIluminado
          refInput={input}
          value={texto}
          tramos={tramos}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="viernes, a las 18, en 2 horas…"
          aria-label="Mover a"
          spellCheck={false}
        />
        <kbd className={movimiento ? "listo" : ""}>{movimiento ? "↩" : "Esc"}</kbd>
      </div>
      <p className="mover-respuesta">
        {movimiento ? movimiento.respuesta.join(" · ") : texto.trim() ? "No entiendo esa fecha" : "¿Para cuándo?"}
      </p>
    </div>
  );
}

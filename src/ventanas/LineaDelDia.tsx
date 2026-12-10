import { useState } from "react";
import { AnimatePresence, motion } from "motion/react-sync";
import type { Item } from "../core/item";
import { posicion, rangoDelDia } from "../core/dia";
import { horaLocal } from "../core/formato";

const pct = (p: number) => `${(p * 100).toFixed(2)}%`;

/**
 * El día como una línea: lo que ya pasó, un sol en la hora actual y una marca por cada
 * cosa con hora de hoy. Al pasar por una marca se ve qué es.
 */
export default function LineaDelDia({ items, ahora }: { items: Item[]; ahora: Date }) {
  const [encima, setEncima] = useState<Item | null>(null);
  const conHora = items.filter((i) => i.has_time && i.due_at);
  const rango = rangoDelDia(
    ahora,
    conHora.map((i) => new Date(i.due_at!)),
  );
  const pAhora = posicion(ahora, rango);

  return (
    <div className="linea-dia">
      <div className="linea-dia-pista">
        <motion.div className="linea-dia-pasado" initial={false} animate={{ width: pct(pAhora) }} />
      </div>

      {conHora.map((item) => {
        const p = posicion(new Date(item.due_at!), rango);
        const clases = ["linea-dia-marca", item.important && "importante", new Date(item.due_at!) < ahora && "pasada"];
        return (
          <motion.span
            key={item.id}
            className={clases.filter(Boolean).join(" ")}
            style={{ left: pct(p) }}
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            exit={{ scaleY: 0, opacity: 0 }}
            onMouseEnter={() => setEncima(item)}
            onMouseLeave={() => setEncima(null)}
          />
        );
      })}

      {/* El sol: la hora actual, con un brillo que respira despacio. */}
      <motion.span className="linea-dia-sol" initial={false} animate={{ left: pct(pAhora) }}>
        <motion.span
          className="linea-dia-brillo"
          animate={{ scale: [1, 1.9, 1], opacity: [0.45, 0, 0.45] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
      </motion.span>

      <AnimatePresence>
        {encima && (
          <motion.span
            key={encima.id}
            className="linea-dia-etiqueta"
            // Que no se salga por los bordes.
            style={{ left: pct(Math.min(0.85, Math.max(0.15, posicion(new Date(encima.due_at!), rango)))) }}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            <b>{horaLocal(encima.due_at!)}</b> {encima.title}
          </motion.span>
        )}
      </AnimatePresence>

      <span className="linea-dia-hora inicio">{rango.inicio.getHours()}</span>
      <span className="linea-dia-hora fin">{rango.fin.getHours() || 24}</span>
    </div>
  );
}

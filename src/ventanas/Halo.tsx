import { useMemo, useState } from "react";
import { motion } from "motion/react-sync";
import type { Item } from "../core/item";
import { describirDiaPasado } from "../core/formato";
import { halosDelHistorial, LARGO_TRAZO, type HaloDelDia, type Trazo } from "../core/halo";

const RADIO = 35;
const SEPARACION_CAPAS = 4.4;

/** Arco de un trazo en un lienzo de 100 × 100, con el giro 0 arriba. */
function arco({ giro, capa }: Trazo): string {
  const r = RADIO + capa * SEPARACION_CAPAS;
  const punto = (g: number) => {
    const a = g * 2 * Math.PI;
    return `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`;
  };
  return `M${punto(giro - LARGO_TRAZO / 2)}A${r} ${r} 0 0 1 ${punto(giro + LARGO_TRAZO / 2)}`;
}

/** Un halo: el anillo tenue del día y un trazo de luz por cada cosa hecha. */
function Halo({ halo, grande = false }: { halo: HaloDelDia; grande?: boolean }) {
  return (
    <svg className={grande ? "halo grande" : "halo"} viewBox="0 0 100 100" aria-hidden>
      <circle className="halo-base" cx="50" cy="50" r={RADIO - 4.5} />
      {halo.trazos.map((t, i) => (
        <motion.path
          key={t.id}
          d={arco(t)}
          stroke={t.color}
          className={t.importante ? "trazo importante" : "trazo"}
          style={t.importante ? { filter: `drop-shadow(0 0 ${grande ? 3 : 5}px ${t.color})` } : undefined}
          initial={grande ? { pathLength: 0, opacity: 0 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.3), ease: "easeOut" }}
        />
      ))}
    </svg>
  );
}

interface Props {
  hechos: Item[];
  ahora: Date;
  /** Clic en un día con cosas hechas: la lista va a ese día. */
  alElegir: (dia: string) => void;
}

/** Cabecera de Hechas: el halo de un día en grande y la colección de los últimos 30. */
export default function Halos({ hechos, ahora, alElegir }: Props) {
  const halos = useMemo(() => halosDelHistorial(hechos, ahora), [hechos, ahora]);
  /** Día bajo el ratón; si no hay, se ve el último con algo hecho. */
  const [mirado, setMirado] = useState<string | null>(null);
  const conAlgo = halos.filter((h) => h.trazos.length > 0);
  const halo = halos.find((h) => h.dia === mirado) ?? conAlgo[conAlgo.length - 1] ?? halos[halos.length - 1];
  const cuenta = halo.trazos.length;

  return (
    <section className="halos" onMouseLeave={() => setMirado(null)}>
      <div className="halo-del-dia">
        <div className="halo-marco">
          <Halo key={halo.dia} halo={halo} grande />
          <span className="halo-cuenta">{cuenta}</span>
        </div>
        <p>{describirDiaPasado(halo.fecha, ahora)}</p>
      </div>
      <div className="halo-coleccion">
        {halos.map((h) => (
          <button
            key={h.dia}
            className={h.dia === halo.dia ? "halo-boton mirado" : "halo-boton"}
            aria-label={`${describirDiaPasado(h.fecha, ahora)}: ${h.trazos.length} hechas`}
            tabIndex={-1}
            onMouseEnter={() => setMirado(h.dia)}
            onClick={() => h.trazos.length > 0 && alElegir(h.dia)}
          >
            <Halo halo={h} />
          </button>
        ))}
      </div>
    </section>
  );
}

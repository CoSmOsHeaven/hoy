import type { Ref } from "react";
import { motion } from "motion/react-sync";

/** Qué luz lleva la captura: naranja si importa, azul si tiene fecha, neutra si es una tarea suelta. */
export type Tono = "importante" | "tiempo" | "neutro";

interface Props {
  tono: Tono;
  /** Ha entendido una fecha: el anillo se cierra. */
  cerrado: boolean;
  ref?: Ref<SVGSVGElement>;
}

/** El anillo de Halo junto al campo. Solo cambia al entender algo, no con cada tecla. */
export default function Anillo({ tono, cerrado, ref }: Props) {
  return (
    <svg ref={ref} className={`anillo ${tono}`} viewBox="0 0 28 28" aria-hidden>
      <circle className="anillo-base" cx="14" cy="14" r="11" />
      <motion.circle
        className="anillo-arco"
        cx="14"
        cy="14"
        r="11"
        // Empieza arriba, como el icono de la barra.
        transform="rotate(-90 14 14)"
        initial={false}
        animate={{ pathLength: cerrado ? 1 : 0, opacity: cerrado ? 1 : 0 }}
        transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1], opacity: { duration: 0.12 } }}
      />
      <circle className="anillo-punto" cx="14" cy="14" r="4" />
    </svg>
  );
}

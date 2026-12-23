import { memo, type CSSProperties } from "react";
import { trazoDeLuna, type Cielo as DatosDelCielo, type Degradado } from "../core/cielo";

/** Estrellas fijas (x en %, y en px, radio en px): siempre las mismas, como un cielo de verdad. */
const ESTRELLAS = [
  [4, 12, 0.7], [11, 30, 0.5], [17, 8, 0.6], [23, 44, 0.5], [29, 20, 0.9], [36, 9, 0.5], [41, 33, 0.6],
  [47, 16, 0.7], [52, 50, 0.5], [57, 7, 0.9], [62, 28, 0.5], [67, 14, 0.6], [71, 42, 0.8], [76, 22, 0.5],
  [81, 9, 0.7], [85, 48, 0.5], [89, 31, 0.9], [93, 15, 0.5], [97, 38, 0.7], [8, 54, 0.6], [34, 58, 0.5],
];
const RADIO_LUNA = 7;

/** El arco del astro queda en la esquina derecha, por encima de las pestañas: no pasa por detrás del texto. */
const posicionDelAstro = ({ x, altura }: DatosDelCielo["astro"]) => ({
  x: `${72 + x * 21}%`,
  y: `${30 - altura * 12}px`,
});

/** El color del horizonte, junto al astro; el de lo alto, alrededor. */
const fondo = ([arriba, abajo]: Degradado) =>
  `radial-gradient(circle at var(--astro-x) var(--astro-y), rgb(${abajo.join(" ")}), rgb(${arriba.join(" ")}) 150px)`;

/** La luz de ahora mismo: sale del sol o la luna y se apaga antes de llegar al título. Es decorativa. */
export default memo(function Cielo({ cielo }: { cielo: DatosDelCielo }) {
  const astro = posicionDelAstro(cielo.astro);
  return (
    // Van los dos cielos y estilos.css elige el del tema.
    <div
      className="cielo"
      aria-hidden
      style={
        {
          "--astro-x": astro.x,
          "--astro-y": astro.y,
          "--cielo-claro": fondo(cielo.claro),
          "--cielo-oscuro": fondo(cielo.oscuro),
        } as CSSProperties
      }
    >
      {cielo.estrellas > 0 && (
        <svg className="cielo-estrellas" style={{ opacity: cielo.estrellas }}>
          {ESTRELLAS.map(([x, y, r], i) => (
            <circle key={x} cx={`${x}%`} cy={y} r={r} className={i % 4 === 0 ? "titila" : undefined} />
          ))}
        </svg>
      )}
      <div className={`cielo-astro ${cielo.astro.tipo}`}>
        {cielo.astro.tipo === "luna" && (
          <svg viewBox="-8 -8 16 16">
            <circle r={RADIO_LUNA} className="luna-sombra" />
            <path d={trazoDeLuna(cielo.fase, RADIO_LUNA)} className="luna-luz" />
          </svg>
        )}
      </div>
    </div>
  );
});

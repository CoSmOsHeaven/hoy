import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentProps, type ReactNode, type RefObject } from "react";
import type { Tramo } from "../core/lenguaje";

interface Props extends Omit<ComponentProps<"input">, "ref" | "value"> {
  value: string;
  tramos: Tramo[];
  refInput: RefObject<HTMLInputElement | null>;
}

/**
 * Campo de texto que ilumina lo que la app entiende. Un <input> no admite colores por trozos:
 * su texto es transparente y justo detrás hay una copia con los tramos en color.
 */
export default function CampoIluminado({ value, tramos, refInput, ...resto }: Props) {
  const copia = useRef<HTMLSpanElement>(null);

  // Si el texto no cabe, el input se desplaza: la copia lo sigue.
  const seguir = useCallback(() => {
    if (copia.current && refInput.current) {
      copia.current.style.transform = `translateX(${-refInput.current.scrollLeft}px)`;
    }
  }, [refInput]);
  useLayoutEffect(seguir);
  useEffect(() => {
    const alMover = () => requestAnimationFrame(seguir);
    const input = refInput.current;
    document.addEventListener("selectionchange", alMover);
    input?.addEventListener("scroll", alMover);
    return () => {
      document.removeEventListener("selectionchange", alMover);
      input?.removeEventListener("scroll", alMover);
    };
  }, [seguir, refInput]);

  const trozos: ReactNode[] = [];
  let desde = 0;
  tramos.forEach(({ inicio, fin, tipo }, i) => {
    trozos.push(value.slice(desde, inicio));
    // La clave es el tipo y no el texto: al seguir escribiendo la hora, no se vuelve a encender.
    trozos.push(
      <mark key={`${tipo}-${tramos.slice(0, i).filter((t) => t.tipo === tipo).length}`} className={tipo === "importante" ? "entendido importante" : "entendido"}>
        {value.slice(inicio, fin)}
      </mark>,
    );
    desde = fin;
  });
  trozos.push(value.slice(desde));

  return (
    <div className="campo-iluminado">
      <div className="campo-copia" aria-hidden>
        <span ref={copia}>{trozos}</span>
      </div>
      <input ref={refInput} value={value} {...resto} />
    </div>
  );
}

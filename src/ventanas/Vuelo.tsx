import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { motion, useReducedMotion } from "motion/react-sync";
import type { Tono } from "./Anillo";

/** Lo que manda src-tauri/src/vuelo.rs, en puntos dentro de esta ventana (que ocupa la pantalla). */
interface DatosDelVuelo {
  /** Centro del anillo de la captura. */
  desde: { x: number; y: number };
  hasta: { x: number; y: number };
  tono: Tono;
}

type Punto = [number, number];

/** Segundos que tarda el anillo en recogerse, y la luz en llegar al icono. */
const ENCOGER = 0.2;
const VOLAR = 0.55;
const MS_ONDA = 450;
const ESTELA = 12;
const PASOS = 24;

/** Curva de la captura al icono: sale hacia arriba y se dobla hacia él, cada vez más deprisa. */
function recorrido({ desde, hasta }: DatosDelVuelo): Punto[] {
  const control: Punto = [desde.x + (hasta.x - desde.x) * 0.25, hasta.y + (desde.y - hasta.y) * 0.15];
  return Array.from({ length: PASOS + 1 }, (_, i) => {
    const t = (i / PASOS) ** 1.7;
    const en = (a: number, c: number, b: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * c + t ** 2 * b;
    return [en(desde.x, control[0], hasta.x), en(desde.y, control[1], hasta.y)];
  });
}

/** Ventana transparente que no recibe clics ni foco: por ella vuela lo recién capturado. */
export default function Vuelo() {
  const [vuelos, setVuelos] = useState<{ id: number; datos: DatosDelVuelo }[]>([]);
  const siguiente = useRef(0);
  const activos = useRef(0);

  useEffect(() => {
    const dejar = getCurrentWebviewWindow().listen<DatosDelVuelo>("vuelo", ({ payload }) => {
      activos.current++;
      const id = siguiente.current++;
      setVuelos((v) => [...v, { id, datos: payload }]);
    });
    return () => {
      dejar.then((fn) => fn());
    };
  }, []);

  const terminar = (id: number) => {
    setVuelos((v) => v.filter((x) => x.id !== id));
    // La ventana solo se esconde cuando no queda ninguna luz (⌘↩ puede lanzar varias seguidas).
    if (--activos.current === 0) invoke("terminar_vuelo");
  };

  return (
    <>
      {vuelos.map(({ id, datos }) => (
        <Luz key={id} datos={datos} alTerminar={() => terminar(id)} />
      ))}
    </>
  );
}

function Luz({ datos, alTerminar }: { datos: DatosDelVuelo; alTerminar: () => void }) {
  const { desde, hasta } = datos;
  const [puntos] = useState(() => recorrido(datos));
  const [haLlegado, setHaLlegado] = useState(false);
  const sinMovimiento = useReducedMotion();
  const terminar = useRef(alTerminar);
  terminar.current = alTerminar;

  // Con relojes y no con el final de la animación: pase lo que pase, la ventana se esconde.
  useEffect(() => {
    const msVuelo = sinMovimiento ? 0 : (ENCOGER + VOLAR) * 1000;
    const llegada = window.setTimeout(() => {
      setHaLlegado(true);
      invoke("latir_icono");
    }, msVuelo);
    const final = window.setTimeout(() => terminar.current(), msVuelo + MS_ONDA);
    return () => {
      clearTimeout(llegada);
      clearTimeout(final);
    };
  }, [sinMovimiento]);

  if (sinMovimiento) return null;
  return (
    <div className={`vuelo ${datos.tono}`}>
      {/* El anillo de la captura, en su sitio exacto: se recoge en un punto de luz. */}
      <motion.i
        className="vuelo-anillo"
        style={{ left: desde.x, top: desde.y }}
        initial={{ scale: 1, opacity: 1 }}
        animate={{ scale: [1, 1.25, 0.2], opacity: [1, 1, 0] }}
        transition={{ duration: ENCOGER + 0.04, ease: "easeInOut" }}
      />
      {/* La cabeza (0) y su estela: el mismo recorrido, cada una un poco más tarde y más pequeña. */}
      {Array.from({ length: ESTELA }, (_, i) => (
        <motion.i
          key={i}
          className={i === 0 ? "vuelo-luz cabeza" : "vuelo-luz"}
          initial={{ x: desde.x, y: desde.y, opacity: 0, scale: 1 - i / (ESTELA + 2) }}
          animate={{
            x: puntos.map((p) => p[0]),
            y: puntos.map((p) => p[1]),
            opacity: puntos.map((_, n) => (n === PASOS ? 0 : (1 - i / ESTELA) * (i === 0 ? 1 : 0.55))),
          }}
          transition={{ duration: VOLAR, delay: ENCOGER * 0.8 + i * 0.012, ease: "linear" }}
        />
      ))}
      {haLlegado && (
        <motion.i
          className="vuelo-onda"
          style={{ left: hasta.x, top: hasta.y }}
          initial={{ scale: 0.4, opacity: 0.8 }}
          animate={{ scale: 1.7, opacity: 0 }}
          transition={{ duration: MS_ONDA / 1000, ease: "easeOut" }}
        />
      )}
    </div>
  );
}

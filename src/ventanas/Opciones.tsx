import { useCallback, useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AnimatePresence, motion } from "motion/react-sync";
import { atajoDesdePulsacion, teclasDeAtajo } from "../core/atajos";
import { escribirHora, leerHora, OPCIONES_POR_DEFECTO, type Avisos, type Opciones as TipoOpciones, type Tema } from "../core/opciones";
import { repo } from "../data/repo";

type Estado = { tipo: "guardado" } | { tipo: "error"; texto: string } | null;

export default function Opciones() {
  const [opciones, setOpciones] = useState<TipoOpciones>(OPCIONES_POR_DEFECTO);
  const [estado, setEstado] = useState<Estado>(null);
  const [grabando, setGrabando] = useState(false);
  const [arranque, setArranque] = useState<boolean | null>(null);

  // Se releen cada vez que se abre la ventana.
  useEffect(() => {
    const cargar = () => {
      repo.opciones.leer().then(setOpciones, () => {});
      isEnabled().then(setArranque, () => setArranque(null));
    };
    cargar();
    const dejar = getCurrentWindow().onFocusChanged(({ payload: enfocada }) => {
      if (enfocada) {
        cargar();
        setEstado(null);
      }
    });
    return () => {
      dejar.then((fn) => fn());
    };
  }, []);

  const guardar = useCallback(async (nuevas: TipoOpciones) => {
    try {
      await repo.opciones.guardar(nuevas);
      setOpciones(nuevas);
      setEstado({ tipo: "guardado" });
    } catch (e) {
      setEstado({ tipo: "error", texto: String(e) });
    }
  }, []);

  // Esc cierra la ventana (salvo mientras se graba un atajo: entonces cancela).
  useEffect(() => {
    function alPulsar(e: KeyboardEvent) {
      if (grabando) {
        e.preventDefault();
        if (e.key === "Escape") return setGrabando(false);
        const atajo = atajoDesdePulsacion(e);
        if (!atajo) return;
        setGrabando(false);
        // Primero se registra en Rust; solo si funciona se guarda.
        invoke("cambiar_atajo", { atajo }).then(
          () => guardar({ ...opciones, atajo }),
          (error) => setEstado({ tipo: "error", texto: String(error) }),
        );
      } else if (e.key === "Escape") {
        invoke("cerrar_opciones");
      }
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [grabando, opciones, guardar]);

  const cambiarArranque = async (activo: boolean) => {
    try {
      await (activo ? enable() : disable());
      await repo.opciones.recordarArranque(activo);
      setArranque(activo);
      setEstado({ tipo: "guardado" });
    } catch (e) {
      setEstado({ tipo: "error", texto: String(e) });
    }
  };

  const cambiarHora = (campo: "horaSinHora" | "horaManana" | "horaTarde" | "horaNoche") => (texto: string) => {
    const hora = leerHora(texto);
    if (hora) guardar({ ...opciones, [campo]: hora });
  };

  return (
    <main className="opciones">
      <header className="opciones-cabecera" data-tauri-drag-region>
        <h1 data-tauri-drag-region>Opciones</h1>
      </header>

      <section className="opciones-lista">
        <Opcion titulo="Lo que no tiene hora avisa a las" ayuda="Para lo que tiene día pero no hora, como «mañana comprar pilas».">
          <input
            type="time"
            value={escribirHora(opciones.horaSinHora)}
            onChange={(e) => cambiarHora("horaSinHora")(e.target.value)}
          />
        </Opcion>

        <Opcion titulo="«Mañana» es a las" ayuda="Al capturar «mañana» sin hora, o al pasar algo a mañana con M.">
          <input
            type="time"
            value={escribirHora(opciones.horaManana)}
            onChange={(e) => cambiarHora("horaManana")(e.target.value)}
          />
        </Opcion>

        <Opcion titulo="«Esta tarde» son las" ayuda="Al capturar «esta tarde» o «por la tarde».">
          <input
            type="time"
            value={escribirHora(opciones.horaTarde)}
            onChange={(e) => cambiarHora("horaTarde")(e.target.value)}
          />
        </Opcion>

        <Opcion titulo="«Esta noche» son las" ayuda="Al capturar «esta noche» o «por la noche».">
          <input
            type="time"
            value={escribirHora(opciones.horaNoche)}
            onChange={(e) => cambiarHora("horaNoche")(e.target.value)}
          />
        </Opcion>

        <Opcion titulo="Los insistentes repiten cada" ayuda="Captura con «!!» para que un aviso insista hasta que respondas.">
          <span className="opciones-minutos">
            <input
              type="number"
              min={1}
              max={120}
              value={opciones.insistenciaMin}
              onChange={(e) => {
                const min = Number(e.target.value);
                if (Number.isInteger(min) && min >= 1 && min <= 120) guardar({ ...opciones, insistenciaMin: min });
              }}
            />
            min
          </span>
        </Opcion>

        <Opcion titulo="Avisos" ayuda="Los de Halo se responden con un clic, y se ven aunque tengas un modo de concentración.">
          <Segmentos<Avisos>
            id="avisos"
            valor={opciones.avisos}
            nombres={{ halo: "De Halo", macos: "De macOS" }}
            alElegir={(avisos) => guardar({ ...opciones, avisos })}
          />
        </Opcion>

        <Opcion titulo="Cuenta atrás en la barra" ayuda="«Dentista · 12 min» junto al icono en los últimos 15 minutos.">
          <Interruptor activo={opciones.cuentaAtras} alCambiar={(cuentaAtras) => guardar({ ...opciones, cuentaAtras })} />
        </Opcion>

        <Opcion titulo="Atajo para capturar" ayuda={grabando ? "Pulsa la combinación nueva (Esc cancela)." : "Haz clic y pulsa la combinación nueva."}>
          <button
            className={grabando ? "grabador grabando" : "grabador"}
            onClick={() => {
              setEstado(null);
              setGrabando((g) => !g);
            }}
          >
            {grabando ? (
              "Pulsa el atajo…"
            ) : (
              teclasDeAtajo(opciones.atajo).map((tecla) => <kbd key={tecla}>{tecla}</kbd>)
            )}
          </button>
        </Opcion>

        <Opcion titulo="Apariencia" ayuda="Igual que el sistema, o siempre clara u oscura.">
          <Segmentos<Tema>
            id="tema"
            valor={opciones.tema}
            nombres={{ sistema: "Sistema", claro: "Claro", oscuro: "Oscuro" }}
            alElegir={(tema) => guardar({ ...opciones, tema })}
          />
        </Opcion>

        <Opcion titulo="Abrir al iniciar sesión" ayuda="Halo arranca sola al encender el Mac.">
          <Interruptor activo={arranque} alCambiar={cambiarArranque} />
        </Opcion>
      </section>

      <footer className="opciones-estado">
        <AnimatePresence mode="wait">
          {estado && (
            <motion.p
              key={estado.tipo === "error" ? estado.texto : "guardado"}
              className={estado.tipo === "error" ? "error" : "ok"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {estado.tipo === "error" ? estado.texto : "Guardado ✓"}
            </motion.p>
          )}
        </AnimatePresence>
      </footer>
    </main>
  );
}

/** Selector segmentado: el fondo de la opción elegida se desliza. */
function Segmentos<T extends string>(props: {
  id: string;
  valor: T;
  nombres: Record<T, string>;
  alElegir: (valor: T) => void;
}) {
  const { id, valor, nombres, alElegir } = props;
  return (
    <div className="segmentos" role="radiogroup">
      {(Object.keys(nombres) as T[]).map((v) => (
        <button
          key={v}
          role="radio"
          aria-checked={valor === v}
          className={valor === v ? "segmento activo" : "segmento"}
          onClick={() => alElegir(v)}
        >
          {valor === v && (
            <motion.span layoutId={`segmento-${id}`} className="segmento-fondo" transition={{ type: "spring", stiffness: 600, damping: 40 }} />
          )}
          <span className="segmento-texto">{nombres[v]}</span>
        </button>
      ))}
    </div>
  );
}

/** `activo` null: aún no se sabe (no se puede tocar). */
function Interruptor({ activo, alCambiar }: { activo: boolean | null; alCambiar: (activo: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={activo === true}
      className={activo ? "interruptor activo" : "interruptor"}
      disabled={activo === null}
      onClick={() => alCambiar(!activo)}
    >
      <motion.span layout className="interruptor-bola" transition={{ type: "spring", stiffness: 600, damping: 35 }} />
    </button>
  );
}

function Opcion({ titulo, ayuda, children }: { titulo: string; ayuda: string; children: ReactNode }) {
  return (
    <div className="opcion">
      <div className="opcion-texto">
        <p className="opcion-titulo">{titulo}</p>
        <p className="opcion-ayuda">{ayuda}</p>
      </div>
      <div className="opcion-control">{children}</div>
    </div>
  );
}

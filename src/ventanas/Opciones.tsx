import { useCallback, useEffect, useRef, useState, type KeyboardEvent as TeclaReact, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react-sync";
import { atajoDesdePulsacion, teclasDeAtajo } from "../core/atajos";
import { interpretar } from "../core/lenguaje";
import {
  describirIntervalo,
  escribirHora,
  intervalosDeInsistencia,
  leerHora,
  OPCIONES_POR_DEFECTO,
  type Avisos,
  type Opciones as TipoOpciones,
  type Tema,
} from "../core/opciones";
import { cuandoAvisa } from "../core/respuesta";
import { repo } from "../data/repo";
import { IconoCampana, IconoControles, IconoReloj } from "./iconos";

const PESTANAS = [
  { id: "general", nombre: "General", Icono: IconoControles },
  { id: "horas", nombre: "Horas", Icono: IconoReloj },
  { id: "avisos", nombre: "Avisos", Icono: IconoCampana },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

type CampoHora = "horaSinHora" | "horaManana" | "horaTarde" | "horaNoche";
const CAMPOS_HORA: CampoHora[] = ["horaManana", "horaTarde", "horaNoche", "horaSinHora"];

/** Lo que no se pudo cambiar, y por qué: se dice en su propia fila. */
type Fallo = { campo: keyof TipoOpciones | "arranque" | "prueba"; texto: string } | null;

/** La ventana de ajustes. Todo se guarda al cambiarlo. */
export default function Opciones() {
  const [pestana, setPestana] = useState<Pestana>("general");
  const [opciones, setOpciones] = useState<TipoOpciones>(OPCIONES_POR_DEFECTO);
  const [fallo, setFallo] = useState<Fallo>(null);
  const [grabando, setGrabando] = useState(false);
  const [arranque, setArranque] = useState<boolean | null>(null);
  const [frase, setFrase] = useState("llamar a Ana esta tarde");
  const [probado, setProbado] = useState(false);
  /** Lo último elegido, aunque aún se esté guardando: dos cambios seguidos no se pisan. */
  const ultimas = useRef(opciones);
  const cola = useRef<Promise<void>>(Promise.resolve());

  const cargar = useCallback(async () => {
    await cola.current;
    const leidas = await repo.opciones.leer();
    ultimas.current = leidas;
    setOpciones(leidas);
  }, []);

  // Se releen cada vez que se abre la ventana.
  useEffect(() => {
    const abrir = () => {
      cargar().catch(() => {});
      isEnabled().then(setArranque, () => setArranque(null));
    };
    abrir();
    const dejar = getCurrentWindow().onFocusChanged(({ payload: enfocada }) => {
      if (enfocada) {
        abrir();
        setFallo(null);
        setProbado(false);
      } else {
        setGrabando(false);
      }
    });
    return () => {
      dejar.then((fn) => fn());
    };
  }, [cargar]);

  const guardar = useCallback(
    (cambios: Partial<TipoOpciones>) => {
      const nuevas = { ...ultimas.current, ...cambios };
      ultimas.current = nuevas;
      setOpciones(nuevas);
      setFallo(null);
      cola.current = cola.current
        .then(() => repo.opciones.guardar(nuevas))
        .catch((e) => {
          setFallo({ campo: Object.keys(cambios)[0] as keyof TipoOpciones, texto: `No se ha podido guardar: ${String(e)}` });
          // El control vuelve a lo que hay guardado de verdad.
          cargar().catch(() => {});
        });
    },
    [cargar],
  );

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
          () => guardar({ atajo }),
          (error) => setFallo({ campo: "atajo", texto: String(error) }),
        );
      } else if (e.key === "Escape") {
        invoke("cerrar_opciones");
      } else if (e.metaKey && PESTANAS[Number(e.key) - 1]) {
        // ⌘1–3, como en el panel.
        e.preventDefault();
        setPestana(PESTANAS[Number(e.key) - 1].id);
      }
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [grabando, guardar]);

  const cambiarArranque = async (activo: boolean) => {
    try {
      await (activo ? enable() : disable());
      await repo.opciones.recordarArranque(activo);
      setArranque(activo);
      setFallo(null);
    } catch (e) {
      setFallo({ campo: "arranque", texto: `No se ha podido cambiar: ${String(e)}` });
    }
  };

  const probar = () =>
    invoke("probar_aviso", { deHalo: opciones.avisos === "halo" }).then(
      () => {
        setProbado(true);
        setFallo(null);
      },
      (e) => setFallo({ campo: "prueba", texto: String(e) }),
    );

  const errorDe = (...campos: NonNullable<Fallo>["campo"][]) => (fallo && campos.includes(fallo.campo) ? fallo.texto : null);

  const hora = (campo: CampoHora, titulo: ReactNode, ayuda?: string) => (
    <Fila titulo={titulo} ayuda={ayuda} error={errorDe(campo)} para={campo}>
      <input
        id={campo}
        type="time"
        value={escribirHora(opciones[campo])}
        onChange={(e) => {
          const nueva = leerHora(e.target.value);
          if (nueva) guardar({ [campo]: nueva });
        }}
      />
    </Fila>
  );

  const ahora = new Date();
  const horasCambiadas = CAMPOS_HORA.some((c) => escribirHora(opciones[c]) !== escribirHora(OPCIONES_POR_DEFECTO[c]));

  return (
    <main className="ajustes">
      <header className="ajustes-cabecera" data-tauri-drag-region>
        <h1 data-tauri-drag-region>{PESTANAS.find((p) => p.id === pestana)?.nombre}</h1>
        <div className="ajustes-pestanas" role="tablist" aria-label="Ajustes" data-tauri-drag-region onKeyDown={moverConFlechas}>
          {PESTANAS.map(({ id, nombre, Icono }) => (
            <button
              key={id}
              id={`pestana-${id}`}
              role="tab"
              aria-selected={pestana === id}
              aria-controls="ajustes-hoja"
              tabIndex={pestana === id ? 0 : -1}
              onClick={() => setPestana(id)}
            >
              <Icono />
              {nombre}
            </button>
          ))}
        </div>
      </header>

      <section id="ajustes-hoja" className="ajustes-hoja" role="tabpanel" aria-labelledby={`pestana-${pestana}`}>
        {pestana === "general" && (
          <>
            <div className="ajustes-grupo">
              <Fila titulo="Atajo para capturar" ayuda={grabando ? "Esc cancela" : "Desde cualquier app"} error={errorDe("atajo")}>
                <button
                  className={grabando ? "grabador grabando" : "grabador"}
                  aria-label={grabando ? undefined : `Cambiar el atajo para capturar: ${teclasDeAtajo(opciones.atajo).join(" ")}`}
                  onBlur={() => setGrabando(false)}
                  onClick={(e) => {
                    // En WebKit un clic no enfoca los botones, y sin foco no hay onBlur.
                    e.currentTarget.focus();
                    setFallo(null);
                    setGrabando((g) => !g);
                  }}
                >
                  {grabando ? "Pulsa el atajo…" : teclasDeAtajo(opciones.atajo).map((tecla) => <kbd key={tecla}>{tecla}</kbd>)}
                </button>
              </Fila>
            </div>

            <h2>Apariencia</h2>
            <div className="ajustes-grupo">
              <Fila titulo="Tema" error={errorDe("tema")}>
                <Segmentos<Tema>
                  nombre="Tema"
                  valor={opciones.tema}
                  nombres={{ sistema: "Sistema", claro: "Claro", oscuro: "Oscuro" }}
                  alElegir={(tema) => guardar({ tema })}
                />
              </Fila>
              <Fila
                titulo="Cuenta atrás en la barra de menús"
                ayuda="«Dentista · 12 min», en los últimos 15 minutos"
                error={errorDe("cuentaAtras")}
              >
                <Interruptor
                  nombre="Cuenta atrás en la barra de menús"
                  activo={opciones.cuentaAtras}
                  alCambiar={(cuentaAtras) => guardar({ cuentaAtras })}
                />
              </Fila>
            </div>

            <h2>Inicio</h2>
            <div className="ajustes-grupo">
              <Fila titulo="Abrir Halo al iniciar sesión" error={errorDe("arranque")}>
                <Interruptor nombre="Abrir Halo al iniciar sesión" activo={arranque} alCambiar={cambiarArranque} />
              </Fila>
            </div>
          </>
        )}

        {pestana === "horas" && (
          <>
            <h2>Cuando escribes…</h2>
            <div className="ajustes-grupo">
              {hora("horaManana", <Dicho>mañana</Dicho>, "También al pasar algo a mañana con M")}
              {hora("horaTarde", <Dicho>esta tarde</Dicho>)}
              {hora("horaNoche", <Dicho>esta noche</Dicho>)}
              {hora("horaSinHora", "Otro día, sin hora", "«el viernes», «pasado mañana»")}
            </div>
            <p className="ajustes-pie">
              Si escribes una hora, manda la tuya.
              {horasCambiadas && (
                <button
                  className="ajustes-enlace"
                  onClick={() => {
                    const { horaSinHora, horaManana, horaTarde, horaNoche } = OPCIONES_POR_DEFECTO;
                    guardar({ horaSinHora, horaManana, horaTarde, horaNoche });
                  }}
                >
                  Restablecer horas
                </button>
              )}
            </p>

            <h2>
              <label htmlFor="frase">Pruébalo</label>
            </h2>
            <div className="ajustes-grupo ajustes-prueba">
              <input id="frase" value={frase} spellCheck={false} autoComplete="off" onChange={(e) => setFrase(e.target.value)} />
              <p aria-live="polite">
                {frase.trim() ? cuandoAvisa(interpretar(frase, ahora, opciones), ahora, opciones) : "Escribe algo como en la captura"}
              </p>
            </div>
          </>
        )}

        {pestana === "avisos" && (
          <>
            <h2>Cómo te avisa</h2>
            <div className="ajustes-cartas" role="radiogroup" aria-label="Cómo te avisa" onKeyDown={moverConFlechas}>
              <Carta
                de="halo"
                elegida={opciones.avisos}
                titulo="Isla de Halo"
                ayuda="Se ve aunque tengas un modo de concentración"
                alElegir={(avisos) => guardar({ avisos })}
              />
              <Carta
                de="macos"
                elegida={opciones.avisos}
                titulo="Notificación de macOS"
                ayuda="Respeta los modos de concentración"
                alElegir={(avisos) => guardar({ avisos })}
              />
            </div>
            {errorDe("avisos", "prueba") && (
              <p className="ajustes-error" role="alert">
                {errorDe("avisos", "prueba")}
              </p>
            )}
            <div className="ajustes-probar">
              <p aria-live="polite">
                {probado && opciones.avisos === "macos" && "¿No llega? Revisa Notificaciones en Ajustes del Sistema."}
              </p>
              <button className="ajustes-boton" onClick={probar}>
                Enviar aviso de prueba
              </button>
            </div>

            <h2>Avisos insistentes</h2>
            <div className="ajustes-grupo">
              <Fila titulo="Repetir hasta que respondas" error={errorDe("insistenciaMin")} para="insistencia">
                <select id="insistencia" value={opciones.insistenciaMin} onChange={(e) => guardar({ insistenciaMin: Number(e.target.value) })}>
                  {intervalosDeInsistencia(opciones.insistenciaMin).map((min) => (
                    <option key={min} value={min}>
                      {describirIntervalo(min)}
                    </option>
                  ))}
                </select>
              </Fila>
            </div>
            <p className="ajustes-pie">
              <span>
                Añade <Dicho>!!</Dicho> al capturar para que un aviso insista.
              </span>
            </p>
          </>
        )}
      </section>
    </main>
  );
}

/** ← y → (o ↑ y ↓) pasan de una pestaña o de una opción a otra, y la eligen. */
function moverConFlechas(e: TeclaReact<HTMLElement>) {
  const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!paso) return;
  e.preventDefault();
  const botones = [...e.currentTarget.querySelectorAll("button")];
  const actual = botones.indexOf(document.activeElement as HTMLButtonElement);
  if (actual < 0) return;
  const siguiente = botones[(actual + paso + botones.length) % botones.length];
  siguiente.focus();
  siguiente.click();
}

/** Lo que se escribe al capturar: «mañana», «!!». */
function Dicho({ children }: { children: string }) {
  return <span className="ajustes-dicho">«{children}»</span>;
}

/** Selector segmentado: el fondo de la opción elegida se desliza. */
function Segmentos<T extends string>(props: {
  nombre: string;
  valor: T;
  nombres: Record<T, string>;
  alElegir: (valor: T) => void;
}) {
  const { nombre, valor, nombres, alElegir } = props;
  return (
    <div className="segmentos" role="radiogroup" aria-label={nombre} onKeyDown={moverConFlechas}>
      {(Object.keys(nombres) as T[]).map((v) => (
        <button
          key={v}
          role="radio"
          aria-checked={valor === v}
          tabIndex={valor === v ? 0 : -1}
          className={valor === v ? "segmento activo" : "segmento"}
          onClick={() => alElegir(v)}
        >
          {valor === v && (
            <motion.span
              layoutId={`segmento-${nombre}`}
              layoutDependency={valor}
              className="segmento-fondo"
              transition={{ type: "spring", stiffness: 600, damping: 40 }}
            />
          )}
          <span className="segmento-texto">{nombres[v]}</span>
        </button>
      ))}
    </div>
  );
}

/** Una forma de avisar, con un dibujo de dónde sale en la pantalla. */
function Carta(props: { de: Avisos; elegida: Avisos; titulo: string; ayuda: string; alElegir: (avisos: Avisos) => void }) {
  const { de, elegida, titulo, ayuda, alElegir } = props;
  return (
    <button className="ajustes-carta" role="radio" aria-checked={elegida === de} tabIndex={elegida === de ? 0 : -1} onClick={() => alElegir(de)}>
      <span className="ajustes-pantalla" aria-hidden>
        <span className={de === "halo" ? "mini-isla" : "mini-notificacion"}>Dentista</span>
      </span>
      <span className="ajustes-carta-titulo">{titulo}</span>
      <span className="ajustes-ayuda">{ayuda}</span>
    </button>
  );
}

/** `activo` null: aún no se sabe (no se puede tocar). */
function Interruptor({ nombre, activo, alCambiar }: { nombre: string; activo: boolean | null; alCambiar: (activo: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-label={nombre}
      aria-checked={activo === true}
      className={activo ? "interruptor activo" : "interruptor"}
      disabled={activo === null}
      onClick={() => alCambiar(!activo)}
    >
      {/* Solo se anima al cambiar: si la fila se mueve (sale un error), va con ella. */}
      <motion.span layout layoutDependency={activo} className="interruptor-bola" transition={{ type: "spring", stiffness: 600, damping: 35 }} />
    </button>
  );
}

/** Un ajuste. `para`: el id de su control, si es un campo. */
function Fila(props: { titulo: ReactNode; ayuda?: string; error?: string | null; para?: string; children: ReactNode }) {
  const { titulo, ayuda, error, para, children } = props;
  return (
    <div className="ajustes-fila">
      <div className="ajustes-texto">
        {para ? <label htmlFor={para}>{titulo}</label> : <p>{titulo}</p>}
        {ayuda && <p className="ajustes-ayuda">{ayuda}</p>}
        {error && (
          <p className="ajustes-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

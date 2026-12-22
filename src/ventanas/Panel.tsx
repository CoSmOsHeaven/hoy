import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion, type Variants } from "motion/react-sync";
import { cieloDe } from "../core/cielo";
import type { Item } from "../core/item";
import { describirAtraso, describirCuando, describirDia, describirDiaPasado, horaLocal } from "../core/formato";
import {
  diaDeCompletado,
  esAtrasado,
  indiceDeAhora,
  inicioDelHistorial,
  itemsDeHoy,
  itemsHechos,
  itemsProximos,
  yaPaso,
} from "../core/vistas";
import { teclasDeAtajo } from "../core/atajos";
import { OPCIONES_POR_DEFECTO } from "../core/opciones";
import { deRrule, describirRepeticion } from "../core/repeticion";
import { IconoNotas, IconoRepetir } from "./iconos";
import Detalle from "./Detalle";
import { repo } from "../data/repo";
import { escucharAccionesDeAvisos } from "./accionesDeAvisos";
import Amanecer from "./Amanecer";
import Cielo from "./Cielo";
import Halos from "./Halo";
import { ENTRADA_VENTANA, useApertura } from "./useApertura";

type Vista = "hoy" | "proximos" | "hechas";

/** Pestañas en orden (Tab las recorre), con su estado vacío. */
const VISTAS: { id: Vista; nombre: string; vacia: [string, string] }[] = [
  { id: "hoy", nombre: "Hoy", vacia: ["Día despejado.", "Nada pendiente para hoy."] },
  { id: "proximos", nombre: "Próximos", vacia: ["Horizonte tranquilo.", "Nada programado para los próximos días."] },
  { id: "hechas", nombre: "Hechas", vacia: ["Aún nada hecho.", "Lo que completes se queda aquí 30 días."] },
];

const indiceDe = (v: Vista) => VISTAS.findIndex((x) => x.id === v);

/** Lo completado se ve tachado este tiempo antes de irse (y se puede deshacer). */
const MS_ANTES_DE_DESAPARECER = 3000;

/** P pospone esto (como el +10 min del documento). */
const MINUTOS_AL_POSPONER = 10;

const MUELLE = { type: "spring", stiffness: 600, damping: 40 } as const;

/** Al cambiar de pestaña, la lista entra desde el lado hacia el que vas. */
const CAMBIO_DE_VISTA: Variants = {
  entra: (sentido: number) => ({ opacity: 0, x: sentido * 18 }),
  quieta: { opacity: 1, x: 0, transition: { duration: 0.16, ease: "easeOut" } },
  sale: (sentido: number) => ({ opacity: 0, x: sentido * -18, transition: { duration: 0.1 } }),
};

export default function Panel() {
  const [vista, setVista] = useState<Vista>("hoy");
  const [sentido, setSentido] = useState(1);
  const [pendientes, setPendientes] = useState<Item[]>([]);
  const [hechos, setHechos] = useState<Item[]>([]);
  const [completando, setCompletando] = useState<Map<string, Item>>(new Map());
  const [seleccion, setSeleccion] = useState(0);
  const [ahora, setAhora] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [atajo, setAtajo] = useState(OPCIONES_POR_DEFECTO.atajo);
  /** Elemento del aviso pulsado: al abrirse, el panel va a su pestaña y lo selecciona. */
  const [enfocarId, setEnfocarId] = useState<string | null>(null);
  /** Elemento abierto en detalle (Enter o doble clic), o null si se ve la lista. */
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const temporizadores = useRef(new Map<string, number>());
  /** Completar devuelve la siguiente ocurrencia de lo que se repite: deshacer la borra. */
  const siguientes = useRef(new Map<string, Promise<string | null>>());
  const filas = useRef(new Map<string, HTMLLIElement>());
  /** ⌘ pulsado: los atajos salen junto a lo que manejan (no hay pie fijo de ayuda). */
  const conCmd = useConCmd();

  const cargar = useCallback(() => {
    setAhora(new Date());
    repo.items.pendientes().then(
      (items) => {
        setPendientes(items);
        setError(null);
      },
      (e) => setError(String(e)),
    );
    repo.items.completadosDesde(inicioDelHistorial(new Date())).then(setHechos, (e) => setError(String(e)));
    repo.opciones.leer().then((o) => setAtajo(o.atajo), () => {});
  }, []);

  // Recarga al arrancar, al abrir el panel y cuando cambian los datos (p. ej. una captura).
  const apertura = useApertura(cargar);
  useEffect(() => {
    cargar();
    const suscripciones = [
      repo.items.alCambiar(cargar),
      repo.opciones.alCambiar(cargar),
      // El panel está siempre cargado (aunque oculto): aplica las acciones de los avisos.
      escucharAccionesDeAvisos(setEnfocarId),
    ];
    return () => {
      suscripciones.forEach((s) => s.then((dejar) => dejar()));
    };
  }, [cargar]);

  // El reloj avanza aunque no cambie nada (la línea del día, lo atrasado…).
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(intervalo);
  }, []);

  // Las vistas se calculan en src/core. Lo que se está completando sigue en su sitio, tachado.
  const visibles = useMemo(() => {
    const todos = [
      ...pendientes.filter((i) => !completando.has(i.id)),
      ...[...completando.values()].map((i) => ({ ...i, completed_at: null })),
    ];
    return {
      hoy: itemsDeHoy(todos, ahora),
      proximos: itemsProximos(todos, ahora),
      hechas: itemsHechos(hechos, ahora),
    };
  }, [pendientes, hechos, completando, ahora]);

  // Al llegar desde un aviso: busca el elemento en las vistas y lo selecciona.
  useEffect(() => {
    if (!enfocarId) return;
    for (const v of VISTAS) {
      const indice = visibles[v.id].findIndex((i) => i.id === enfocarId);
      if (indice >= 0) {
        setSentido(indiceDe(v.id) >= indiceDe(vista) ? 1 : -1);
        setVista(v.id);
        setSeleccion(indice);
        setEnfocarId(null);
        return;
      }
    }
    // Puede que aún no esté cargado: se espera un poco antes de darlo por perdido.
    const plazo = window.setTimeout(() => setEnfocarId(null), 2000);
    return () => clearTimeout(plazo);
  }, [enfocarId, visibles, vista]);

  const lista = visibles[vista];
  const enDetalle =
    detalleId === null
      ? null
      : (completando.get(detalleId) ??
        pendientes.find((i) => i.id === detalleId) ??
        hechos.find((i) => i.id === detalleId) ??
        null);
  const cerrarDetalle = useCallback(() => {
    setDetalleId(null);
    // El foco vuelve al panel para que funcionen sus teclas.
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);

  // Al ocultar el panel se vuelve a la lista.
  useEffect(() => {
    if (apertura === "oculta") setDetalleId(null);
  }, [apertura]);
  const seleccionado = lista[Math.min(seleccion, lista.length - 1)];

  useEffect(() => {
    const fila = seleccionado && filas.current.get(seleccionado.id);
    if (!fila) return;
    // La primera fila lleva arriba del todo: así se ven también los halos de Hechas.
    if (seleccionado === lista[0]) fila.closest(".vista")?.scrollTo({ top: 0 });
    else fila.scrollIntoView({ block: "nearest" });
  }, [seleccionado]);

  const irA = useCallback((destino: Vista) => {
    // Desde el detalle, cambiar de pestaña lo cierra (al cerrarse guarda lo pendiente).
    setDetalleId(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setVista((actual) => {
      setSentido(indiceDe(destino) >= indiceDe(actual) ? 1 : -1);
      return destino;
    });
    setSeleccion(0);
  }, []);

  const quitarDeCompletando = (id: string) =>
    setCompletando((m) => {
      const copia = new Map(m);
      copia.delete(id);
      return copia;
    });

  const alternarHecho = useCallback(async (item: Item) => {
    const temporizador = temporizadores.current.get(item.id);
    if (temporizador !== undefined) {
      // Deshacer dentro del margen.
      clearTimeout(temporizador);
      temporizadores.current.delete(item.id);
      quitarDeCompletando(item.id);
      const siguiente = await siguientes.current.get(item.id);
      siguientes.current.delete(item.id);
      await repo.items.reabrir(item.id, siguiente);
      return;
    }
    setCompletando((m) => new Map(m).set(item.id, item));
    invoke("toque_haptico");
    temporizadores.current.set(
      item.id,
      window.setTimeout(() => {
        temporizadores.current.delete(item.id);
        siguientes.current.delete(item.id);
        quitarDeCompletando(item.id);
      }, MS_ANTES_DE_DESAPARECER),
    );
    const completado = repo.items.completar(item.id);
    siguientes.current.set(item.id, completado);
    await completado;
  }, []);

  const borrar = useCallback((item: Item) => repo.items.borrar(item.id), []);

  /** En Hechas, Espacio (o el círculo) reabre: vuelve a su sitio entre lo pendiente. */
  const alternar = useCallback(
    (item: Item) => (vista === "hechas" ? repo.items.reabrir(item.id) : alternarHecho(item)),
    [vista, alternarHecho],
  );

  // Teclado: ↑↓ moverse, Espacio hecho, ⌫/Supr borrar, Tab/⇧Tab cambiar de vista, Esc cerrar.
  useEffect(() => {
    function alPulsar(e: KeyboardEvent) {
      if (detalleId) return; // el detalle lleva su propio teclado
      switch (e.key) {
        case "Enter":
          e.preventDefault();
          if (seleccionado) setDetalleId(seleccionado.id);
          break;
        case "ArrowDown":
          e.preventDefault();
          setSeleccion((s) => Math.min(s + 1, lista.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSeleccion((s) => Math.max(s - 1, 0));
          break;
        case " ":
          e.preventDefault();
          if (seleccionado) alternar(seleccionado);
          break;
        case "p":
        case "P":
          e.preventDefault();
          if (seleccionado && vista !== "hechas") repo.items.posponer(seleccionado.id, MINUTOS_AL_POSPONER);
          break;
        case "m":
        case "M":
          e.preventDefault();
          if (seleccionado && vista !== "hechas") repo.items.aManana(seleccionado.id);
          break;
        case "Backspace":
        case "Delete":
          e.preventDefault();
          if (seleccionado) borrar(seleccionado);
          break;
        case "i":
        case "I":
        case "!":
          // Marca o quita "importante" (lo insistente sigue siéndolo: se elige al capturar con !!).
          e.preventDefault();
          if (seleccionado && vista !== "hechas") repo.items.editar(seleccionado.id, { important: !seleccionado.important });
          break;
        case "n":
        case "N":
          if (e.metaKey) {
            e.preventDefault();
            invoke("abrir_captura");
          }
          break;
        case "1":
        case "2":
        case "3":
          if (e.metaKey) {
            e.preventDefault();
            irA(VISTAS[Number(e.key) - 1].id);
          }
          break;
        case "Tab": {
          e.preventDefault();
          const paso = e.shiftKey ? VISTAS.length - 1 : 1;
          irA(VISTAS[(indiceDe(vista) + paso) % VISTAS.length].id);
          break;
        }
        case "Escape":
          invoke("cerrar_panel");
          break;
        case ",":
          if (e.metaKey) {
            e.preventDefault();
            invoke("abrir_opciones");
          }
          break;
      }
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [lista.length, seleccionado, vista, alternar, borrar, irA, detalleId]);

  const [titularVacio, textoVacio] = VISTAS[indiceDe(vista)].vacia;
  const cielo = useMemo(() => cieloDe(ahora), [ahora]);

  /** Clic en un halo: selecciona lo último hecho ese día y lo deja a la vista. */
  const irAlDia = (dia: string) => {
    const indice = lista.findIndex((i) => diaDeCompletado(i) === dia);
    if (indice < 0) return;
    setSeleccion(indice);
    if (indice > 0) filas.current.get(lista[indice].id)?.scrollIntoView({ block: "center" });
  };
  const indiceAhora = vista === "hoy" ? indiceDeAhora(lista, ahora) : null;

  return (
    <motion.main
      className="panel"
      variants={ENTRADA_VENTANA}
      initial="oculta"
      animate={apertura}
      // Los botones no cogen el foco al hacer clic: el teclado lo lleva el panel entero
      // (si no, salía el anillo de foco y Espacio "pulsaba" el botón enfocado).
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
    >
      <header className={cielo.oscuro ? "cabecera cielo-oscuro" : "cabecera cielo-claro"}>
        <Cielo cielo={cielo} />
        <p className="fecha">{describirDia(ahora)}</p>
        {/* El subrayado crece (o se recoge) desde el lado hacia el que te mueves. */}
        <nav className={sentido > 0 ? "pestañas hacia-derecha" : "pestañas hacia-izquierda"}>
          {VISTAS.map((v, n) => (
            <motion.button
              key={v.id}
              // layout: el tamaño cambia de golpe y Motion anima la transición con
              // transformaciones (FLIP), sin recalcular el layout en cada fotograma.
              layout
              transition={{ type: "spring", stiffness: 500, damping: 38 }}
              className={v.id === vista ? "pestaña activa" : "pestaña"}
              onClick={() => irA(v.id)}
              tabIndex={-1}
            >
              <span className="pestaña-nombre">{v.nombre}</span>
              {v.id !== "hechas" && visibles[v.id].length > 0 && (
                <span className="cuenta">{visibles[v.id].length}</span>
              )}
              {conCmd && (
                <span className="atajo-pestaña">
                  <kbd>⌘{n + 1}</kbd>
                </span>
              )}
            </motion.button>
          ))}
        </nav>
      </header>

      {error && <p className="aviso-error">No se pudo leer la base de datos: {error}</p>}

      <div className="contenido">
        <AnimatePresence mode="wait" initial={false} custom={sentido}>
          {enDetalle ? (
            <Detalle
              key={"detalle-" + enDetalle.id}
              item={enDetalle}
              ahora={ahora}
              alCerrar={cerrarDetalle}
              alCambiarPestaña={(cambio) =>
                irA(
                  "paso" in cambio
                    ? VISTAS[(indiceDe(vista) + cambio.paso + VISTAS.length) % VISTAS.length].id
                    : VISTAS[cambio.indice].id,
                )
              }
            />
          ) : (
            <motion.div
              key={vista}
              className="vista"
              custom={sentido}
              variants={CAMBIO_DE_VISTA}
              initial="entra"
              animate="quieta"
              exit="sale"
            >
              {vista === "hechas" && lista.length > 0 && (
                <Halos hechos={lista} ahora={ahora} alElegir={irAlDia} />
              )}
              {lista.length === 0 ? (
                <motion.div
                  className="vacio"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: 0.05 } }}
                >
                  {vista === "hoy" && <Amanecer />}
                  <p className="vacio-titular">{titularVacio}</p>
                  <p>{textoVacio}</p>
                  <p className="vacio-atajo">
                    {teclasDeAtajo(atajo).map((tecla) => (
                      <kbd key={tecla}>{tecla}</kbd>
                    ))}{" "}
                    para capturar
                  </p>
                </motion.div>
              ) : (
                <ul className="lista">
                  <AnimatePresence initial={false} mode="popLayout">
                    {lista.flatMap((item, i) => {
                      const fila = (
                        <Fila
                          key={item.id}
                          item={item}
                          vista={vista}
                          ahora={ahora}
                          seleccionada={item === seleccionado}
                          pasada={vista === "hoy" && yaPaso(item, ahora)}
                          conCmd={conCmd}
                          hecha={vista === "hechas" || completando.has(item.id)}
                          alSeleccionar={() => setSeleccion(i)}
                          alAbrir={() => setDetalleId(item.id)}
                          alAlternarHecho={() => alternar(item)}
                          alBorrar={() => borrar(item)}
                          refFila={(el) => {
                            if (el) filas.current.set(item.id, el);
                            else filas.current.delete(item.id);
                          }}
                        />
                      );
                      // Separadores: en Hechas, el día en que se completó; en Hoy, dónde empieza lo sin fecha.
                      let grupo: [string, string] | null = null;
                      if (vista === "hechas") {
                        const dia = diaDeCompletado(item);
                        if (i === 0 || diaDeCompletado(lista[i - 1]) !== dia)
                          grupo = ["dia-" + dia, describirDiaPasado(new Date(item.completed_at!), ahora)];
                      } else if (vista === "hoy" && item.due_at === null && i > 0 && lista[i - 1].due_at !== null) {
                        grupo = ["sin-fecha", "Sin fecha"];
                      }
                      const antes = [];
                      if (vista === "hoy" && i === indiceAhora) antes.push(<Ahora key="ahora" ahora={ahora} />);
                      if (grupo)
                        antes.push(
                          <motion.li key={grupo[0]} className="grupo" layout="position" exit={{ opacity: 0 }}>
                            {grupo[1]}
                          </motion.li>,
                        );
                      return [...antes, fila];
                    })}
                    {vista === "hoy" && indiceAhora === lista.length && <Ahora key="ahora" ahora={ahora} />}
                  </AnimatePresence>
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Sin pie fijo: los atajos de la fila salen al mantener ⌘; en el detalle, aquí abajo. */}
      <AnimatePresence>
        {conCmd && enDetalle && (
          <motion.footer
            className="ayuda"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            <span>
              <kbd>Esc</kbd> volver
            </span>
            <span>
              <kbd>⌘</kbd>
              <kbd>↩</kbd> listo
            </span>
            <span>clic en las notas para editarlas</span>
          </motion.footer>
        )}
      </AnimatePresence>
      <span className={conCmd ? "pista-cmd oculta" : "pista-cmd"} aria-hidden>
        ⌘ atajos
      </span>
    </motion.main>
  );
}

interface PropsFila {
  item: Item;
  vista: Vista;
  ahora: Date;
  seleccionada: boolean;
  /** En Hoy, ya pasó su hora: se ve más apagada. */
  pasada: boolean;
  conCmd: boolean;
  hecha: boolean;
  alSeleccionar: () => void;
  alAbrir: () => void;
  alAlternarHecho: () => void;
  alBorrar: () => void;
  refFila: (el: HTMLLIElement | null) => void;
  /** Lo pasa AnimatePresence (mode="popLayout") para medir la fila al salir. */
  ref?: Ref<HTMLLIElement>;
}

function Fila(props: PropsFila) {
  const { item, vista, ahora, seleccionada, pasada, conCmd, hecha } = props;
  const { alSeleccionar, alAbrir, alAlternarHecho, alBorrar, refFila, ref } = props;
  const atrasada = esAtrasado(item, ahora);
  const clases = ["fila", hecha && "hecha", item.important && "importante", pasada && "pasada"]
    .filter(Boolean)
    .join(" ");
  const regla = item.rrule ? deRrule(item.rrule) : null;
  // Hoy y Hechas leen como una agenda: la hora a la izquierda. Próximos lleva el día a la derecha.
  const hora =
    vista === "hechas"
      ? item.completed_at && horaLocal(item.completed_at)
      : vista === "hoy" && item.due_at
        ? atrasada
          ? describirAtraso(item.due_at, ahora)
          : item.has_time
            ? horaLocal(item.due_at)
            : null
        : null;
  const cuando = vista === "proximos" && item.due_at ? describirCuando(item.due_at, item.has_time, ahora) : null;
  const atajos = conCmd && seleccionada;

  return (
    <motion.li
      ref={(el) => {
        refFila(el);
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      layout="position"
      className={clases}
      onMouseDown={alSeleccionar}
      onDoubleClick={alAbrir}
      initial={{ opacity: 0, y: -10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      // Lo completado se desvanece hacia arriba; lo borrado sale hacia la izquierda.
      exit={hecha ? { opacity: 0, y: -6, scale: 0.97 } : { opacity: 0, x: -48 }}
      transition={MUELLE}
    >
      {seleccionada && <motion.div layoutId="seleccion" className="resaltado" transition={MUELLE} />}
      {vista !== "proximos" && <span className={atrasada ? "hora atrasada" : "hora"}>{hora}</span>}
      <motion.button
        className="circulo"
        aria-label={hecha ? "Deshacer" : "Marcar como hecho"}
        onClick={alAlternarHecho}
        tabIndex={-1}
        whileTap={{ scale: 0.85 }}
        animate={hecha ? { scale: [1, 1.18, 1] } : { scale: 1 }}
        transition={{ duration: 0.3 }}
      >
        <svg viewBox="0 0 20 20" aria-hidden>
          <motion.path
            d="M5.5 10.5l3 3 6-6.5"
            initial={false}
            animate={{ pathLength: hecha ? 1 : 0, opacity: hecha ? 1 : 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          />
        </svg>
      </motion.button>
      <span className="titulo">
        <span className="titulo-texto">{item.title}</span>
        {item.notes && (
          <span className="repite" title="Tiene notas" aria-label="Tiene notas">
            <IconoNotas />
          </span>
        )}
        {regla && (
          <span className="repite" title={describirRepeticion(regla)} aria-label={describirRepeticion(regla)}>
            <IconoRepetir />
          </span>
        )}
      </span>
      {atajos ? (
        <span className="atajos-fila">
          <kbd>{vista === "hechas" ? "␣ reabrir" : "␣"}</kbd>
          {vista !== "hechas" && (
            <>
              <kbd>P</kbd>
              <kbd>M</kbd>
            </>
          )}
          <kbd>↩</kbd>
          <kbd>⌫</kbd>
        </span>
      ) : (
        <>
          {!item.completed_at && item.snoozed_until && new Date(item.snoozed_until) > ahora && (
            <span className="pospuesta" title="Pospuesto: vuelve a avisar a esta hora">
              ↻ {horaLocal(item.snoozed_until)}
            </span>
          )}
          {cuando && <span className="cuando">{cuando}</span>}
        </>
      )}
      <button className="borrar" aria-label="Borrar" onClick={alBorrar} tabIndex={-1}>
        <svg viewBox="0 0 16 16" aria-hidden>
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
    </motion.li>
  );
}

/** El marcador "ahora" de Hoy: separa lo que ya pasó de lo que viene y baja con el día. */
function Ahora({ ahora, ref }: { ahora: Date; ref?: Ref<HTMLLIElement> }) {
  return (
    <motion.li
      ref={ref}
      className="ahora"
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={MUELLE}
      aria-label={`Ahora, ${horaLocal(ahora.toISOString())}`}
    >
      <span className="hora">{horaLocal(ahora.toISOString())}</span>
      <span className="ahora-punto">
        <i />
        <motion.i
          className="ahora-brillo"
          animate={{ scale: [1, 1.9, 1], opacity: [0.45, 0, 0.45] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
      </span>
      <span className="ahora-raya" />
    </motion.li>
  );
}

/** true mientras ⌘ está pulsado. Se suelta también al perder el foco (si no, se quedaba "pegado"). */
function useConCmd(): boolean {
  const [pulsado, setPulsado] = useState(false);
  useEffect(() => {
    const alBajar = (e: KeyboardEvent) => setPulsado(e.metaKey);
    const alSubir = (e: KeyboardEvent) => setPulsado(e.metaKey);
    const soltar = () => setPulsado(false);
    window.addEventListener("keydown", alBajar);
    window.addEventListener("keyup", alSubir);
    window.addEventListener("blur", soltar);
    return () => {
      window.removeEventListener("keydown", alBajar);
      window.removeEventListener("keyup", alSubir);
      window.removeEventListener("blur", soltar);
    };
  }, []);
  return pulsado;
}

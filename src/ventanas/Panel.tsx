import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Item } from "../core/item";
import { describirCuando, horaLocal } from "../core/formato";
import { esAtrasado, itemsDeBandeja, itemsDeHoy, itemsProximos } from "../core/vistas";
import { repo } from "../data/repo";

type Vista = "hoy" | "bandeja" | "proximos";

/** Pestañas en orden (Tab las recorre). */
const VISTAS: { id: Vista; nombre: string; vacia: string }[] = [
  { id: "hoy", nombre: "Hoy", vacia: "Nada para hoy." },
  { id: "bandeja", nombre: "Bandeja", vacia: "La bandeja está vacía." },
  { id: "proximos", nombre: "Próximos", vacia: "Nada en los próximos días." },
];

/** Lo completado se ve tachado este tiempo antes de desaparecer (y se puede deshacer). */
const MS_ANTES_DE_DESAPARECER = 3000;

export default function Panel() {
  const [vista, setVista] = useState<Vista>("hoy");
  const [pendientes, setPendientes] = useState<Item[]>([]);
  const [completando, setCompletando] = useState<Map<string, Item>>(new Map());
  const [seleccion, setSeleccion] = useState(0);
  const [ahora, setAhora] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const temporizadores = useRef(new Map<string, number>());
  const filas = useRef(new Map<string, HTMLLIElement>());

  const cargar = useCallback(() => {
    setAhora(new Date());
    repo.items.pendientes().then(
      (items) => {
        setPendientes(items);
        setError(null);
      },
      (e) => setError(String(e)),
    );
  }, []);

  // Recarga al arrancar, cuando cambian los datos (p. ej. una captura) y al abrir el panel.
  useEffect(() => {
    cargar();
    const suscripciones = [
      repo.items.alCambiar(cargar),
      getCurrentWindow().onFocusChanged(({ payload: enfocada }) => enfocada && cargar()),
    ];
    return () => {
      suscripciones.forEach((s) => s.then((dejar) => dejar()));
    };
  }, [cargar]);

  // Las vistas se calculan en src/core. Lo que se está completando sigue en su sitio, tachado.
  const visibles = useMemo(() => {
    const todos = [
      ...pendientes.filter((i) => !completando.has(i.id)),
      ...[...completando.values()].map((i) => ({ ...i, completed_at: null })),
    ];
    return {
      hoy: itemsDeHoy(todos, ahora),
      bandeja: itemsDeBandeja(todos),
      proximos: itemsProximos(todos, ahora),
    };
  }, [pendientes, completando, ahora]);

  const lista = visibles[vista];
  const seleccionado = lista[Math.min(seleccion, lista.length - 1)];

  useEffect(() => {
    if (seleccionado) filas.current.get(seleccionado.id)?.scrollIntoView({ block: "nearest" });
  }, [seleccionado]);

  const alternarHecho = useCallback(async (item: Item) => {
    const temporizador = temporizadores.current.get(item.id);
    if (temporizador !== undefined) {
      // Deshacer dentro del margen.
      clearTimeout(temporizador);
      temporizadores.current.delete(item.id);
      setCompletando((m) => {
        const copia = new Map(m);
        copia.delete(item.id);
        return copia;
      });
      await repo.items.reabrir(item.id);
      return;
    }
    setCompletando((m) => new Map(m).set(item.id, item));
    temporizadores.current.set(
      item.id,
      window.setTimeout(() => {
        temporizadores.current.delete(item.id);
        setCompletando((m) => {
          const copia = new Map(m);
          copia.delete(item.id);
          return copia;
        });
      }, MS_ANTES_DE_DESAPARECER),
    );
    await repo.items.completar(item.id);
  }, []);

  const borrar = useCallback((item: Item) => repo.items.borrar(item.id), []);

  // Teclado: ↑↓ moverse, Espacio hecho, ⌫/Supr borrar, Tab cambiar de vista, Esc cerrar.
  useEffect(() => {
    function alPulsar(e: KeyboardEvent) {
      switch (e.key) {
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
          if (seleccionado) alternarHecho(seleccionado);
          break;
        case "Backspace":
        case "Delete":
          e.preventDefault();
          if (seleccionado) borrar(seleccionado);
          break;
        case "Tab": {
          // Tab: siguiente pestaña; ⇧Tab: anterior.
          e.preventDefault();
          const paso = e.shiftKey ? VISTAS.length - 1 : 1;
          setVista((v) => VISTAS[(VISTAS.findIndex((x) => x.id === v) + paso) % VISTAS.length].id);
          setSeleccion(0);
          break;
        }
        case "Escape":
          invoke("cerrar_panel");
          break;
      }
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [lista.length, seleccionado, alternarHecho, borrar]);

  const pestaña = (v: Vista, nombre: string) => (
    <button
      key={v}
      className={v === vista ? "pestaña activa" : "pestaña"}
      onClick={() => {
        setVista(v);
        setSeleccion(0);
      }}
      tabIndex={-1}
    >
      {nombre}
      {visibles[v].length > 0 && <span className="cuenta">{visibles[v].length}</span>}
    </button>
  );

  return (
    <main className="panel">
      <nav className="pestañas">
        {VISTAS.map((v) => pestaña(v.id, v.nombre))}
      </nav>

      {error && <p className="aviso-error">No se pudo leer la base de datos: {error}</p>}

      {lista.length === 0 ? (
        <p className="vacio">
          {VISTAS.find((v) => v.id === vista)?.vacia}
          <br />
          <kbd>⌃⌥Space</kbd> para capturar.
        </p>
      ) : (
        <ul className="lista">
          {lista.map((item, i) => {
            const hecho = completando.has(item.id);
            const clases = [
              "fila",
              item === seleccionado && "seleccionada",
              hecho && "hecha",
              item.important && "importante",
            ];
            return (
              <li
                key={item.id}
                ref={(el) => {
                  if (el) filas.current.set(item.id, el);
                  else filas.current.delete(item.id);
                }}
                className={clases.filter(Boolean).join(" ")}
                onMouseDown={() => setSeleccion(i)}
              >
                <button
                  className="circulo"
                  aria-label={hecho ? "Deshacer" : "Marcar como hecho"}
                  onClick={() => alternarHecho(item)}
                  tabIndex={-1}
                >
                  {hecho ? "✓" : ""}
                </button>
                <span className="titulo">{item.title}</span>
                {esAtrasado(item, ahora) && <span className="etiqueta atrasada">Atrasada</span>}
                {item.due_at && vista === "proximos" ? (
                  <span className="etiqueta">{describirCuando(item.due_at, item.has_time, ahora)}</span>
                ) : (
                  item.has_time &&
                  item.due_at && <span className="etiqueta">{horaLocal(item.due_at)}</span>
                )}
                <button
                  className="borrar"
                  aria-label="Borrar"
                  onClick={() => borrar(item)}
                  tabIndex={-1}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <footer className="ayuda">↑↓ moverse · Espacio hecho · ⌫ borrar · Tab vista · Esc cerrar</footer>
    </main>
  );
}

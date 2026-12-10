import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { describirCuando } from "../core/formato";
import { interpretar } from "../core/lenguaje";
import { repo } from "../data/repo";

export default function Captura() {
  const input = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardadas, setGuardadas] = useState(0);

  // La ventana se crea oculta al arrancar: el foco hay que darlo cada vez que se muestra.
  useEffect(() => {
    const dejarDeEscuchar = getCurrentWindow().onFocusChanged(({ payload: enfocada }) => {
      if (enfocada) {
        setTexto("");
        setError(null);
        setGuardadas(0);
        input.current?.focus();
      }
    });
    return () => {
      dejarDeEscuchar.then((fn) => fn());
    };
  }, []);

  // Lo entendido, en vivo. Se recalcula con cada tecla: chrono es instantáneo.
  const entendido = useMemo(() => (texto.trim() ? interpretar(texto, new Date()) : null), [texto]);

  async function guardar(seguir: boolean) {
    if (!entendido) return;
    const { title, due_at, has_time, important } = entendido;
    try {
      await repo.items.crear({ title, due_at, has_time, important });
      setTexto("");
      setError(null);
      if (seguir) setGuardadas((n) => n + 1);
      else await invoke("cerrar_captura");
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <main className="captura" data-tauri-drag-region>
      <div className="captura-fila">
        <input
          ref={input}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") invoke("cerrar_captura");
            if (e.key === "Enter") {
              e.preventDefault();
              guardar(e.metaKey);
            }
          }}
          placeholder="Captura algo…"
          autoFocus
          spellCheck={false}
        />
        {error ? (
          <span className="captura-aviso error" title={error}>
            No se pudo guardar
          </span>
        ) : guardadas > 0 ? (
          <span className="captura-aviso">✓ {guardadas}</span>
        ) : null}
      </div>
      <p className="previsualizacion">
        {entendido ? (
          <>
            <span className="previsualizacion-titulo">{entendido.title}</span>
            {" · "}
            {entendido.due_at ? describirCuando(entendido.due_at, entendido.has_time, new Date()) : "Bandeja"}
            {entendido.important && <span className="previsualizacion-importante"> · Importante</span>}
          </>
        ) : (
          "Ej.: mañana 10:00 llamar a Pepe !"
        )}
      </p>
    </main>
  );
}

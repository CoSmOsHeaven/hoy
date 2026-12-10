import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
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

  async function guardar(seguir: boolean) {
    const title = texto.trim();
    if (!title) return;
    try {
      await repo.items.crear({ title });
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
    </main>
  );
}

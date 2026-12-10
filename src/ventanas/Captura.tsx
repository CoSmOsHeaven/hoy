import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export default function Captura() {
  const input = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");

  // La ventana se crea oculta al arrancar: el foco hay que darlo cada vez que se muestra.
  useEffect(() => {
    const dejarDeEscuchar = getCurrentWindow().onFocusChanged(({ payload: enfocada }) => {
      if (enfocada) {
        setTexto("");
        input.current?.focus();
      }
    });
    return () => {
      dejarDeEscuchar.then((fn) => fn());
    };
  }, []);

  return (
    <main className="captura" data-tauri-drag-region>
      <input
        ref={input}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") invoke("cerrar_captura");
        }}
        placeholder="Captura algo…"
        autoFocus
        spellCheck={false}
      />
    </main>
  );
}

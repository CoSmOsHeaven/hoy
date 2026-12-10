// src/data/repo.ts: única puerta de acceso a los datos (regla 6 de compatibilidad).
// La interfaz nunca habla con SQLite directamente; así, cuando llegue la
// sincronización, la cola de cambios se añade aquí sin tocar la interfaz.

import Database from "@tauri-apps/plugin-sql";

/** Debe coincidir con URL_BD en src-tauri/src/basedatos.rs. */
const URL_BD = "sqlite:hoy.db";

let conexion: Promise<Database> | undefined;
function bd(): Promise<Database> {
  // La base ya la abre Rust al arrancar (preload); load() reutiliza esa conexión.
  return (conexion ??= Database.load(URL_BD));
}

export const repo = {
  items: {
    /** Número de elementos no borrados. */
    async count(): Promise<number> {
      const filas = await (await bd()).select<{ n: number }[]>(
        "SELECT COUNT(*) AS n FROM items WHERE deleted_at IS NULL",
      );
      return filas[0]?.n ?? 0;
    },
  },
};

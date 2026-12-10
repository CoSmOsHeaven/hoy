// src/data/repo.ts: única puerta de acceso a los datos (regla 6 de compatibilidad).
// La interfaz nunca habla con SQLite directamente; así, cuando llegue la
// sincronización, la cola de cambios se añade aquí sin tocar la interfaz.

import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import Database from "@tauri-apps/plugin-sql";
import { aIsoUtc } from "../core/fechas";
import { nuevoId } from "../core/ids";
import type { Item, NuevoItem } from "../core/item";
import { filaAItem, valorASql } from "./filas";

/** Debe coincidir con URL_BD en src-tauri/src/basedatos.rs. */
const URL_BD = "sqlite:hoy.db";

/** Evento que se emite a todas las ventanas tras cualquier escritura. */
const EVENTO_CAMBIOS = "items-cambiados";

let conexion: Promise<Database> | undefined;
function bd(): Promise<Database> {
  // La base ya la abre Rust al arrancar (preload); load() reutiliza esa conexión.
  return (conexion ??= Database.load(URL_BD));
}

async function escribir(sql: string, valores: unknown[]): Promise<void> {
  await (await bd()).execute(sql, valores.map(valorASql));
  await emit(EVENTO_CAMBIOS);
}

/** Placeholders $1, $2… para una consulta con n valores, empezando en `desde`. */
function marcadores(n: number, desde = 1): string[] {
  return Array.from({ length: n }, (_, i) => "$" + (desde + i));
}

/** Cambia campos de un elemento y actualiza updated_at (la sincronización se guiará por él). */
function actualizar(id: string, campos: Partial<Pick<Item, "completed_at" | "deleted_at">>) {
  const columnas = Object.keys(campos) as (keyof typeof campos)[];
  const [pUpdated, pId, ...pCampos] = marcadores(columnas.length + 2);
  const asignaciones = columnas.map((c, i) => `${c} = ${pCampos[i]}`).join(", ");
  return escribir(
    `UPDATE items SET ${asignaciones}, updated_at = ${pUpdated} WHERE id = ${pId}`,
    [aIsoUtc(new Date()), id, ...columnas.map((c) => campos[c])],
  );
}

export const repo = {
  items: {
    /** Elementos pendientes (ni completados ni borrados). Las vistas se calculan en src/core. */
    async pendientes(): Promise<Item[]> {
      const filas = await (await bd()).select<Record<string, unknown>[]>(
        "SELECT * FROM items WHERE deleted_at IS NULL AND completed_at IS NULL",
      );
      return filas.map(filaAItem);
    },

    async crear(nuevo: NuevoItem): Promise<Item> {
      const ahora = aIsoUtc(new Date());
      const item: Item = {
        id: nuevoId(),
        title: nuevo.title,
        notes: nuevo.notes ?? null,
        due_at: nuevo.due_at ?? null,
        has_time: nuevo.has_time ?? false,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        important: nuevo.important ?? false,
        insistent: nuevo.insistent ?? false,
        rrule: nuevo.rrule ?? null,
        snoozed_until: null,
        completed_at: null,
        created_at: ahora,
        updated_at: ahora,
        deleted_at: null,
      };
      const columnas = Object.keys(item) as (keyof Item)[];
      await escribir(
        `INSERT INTO items (${columnas.join(", ")}) VALUES (${marcadores(columnas.length).join(", ")})`,
        columnas.map((c) => item[c]),
      );
      return item;
    },

    completar: (id: string) => actualizar(id, { completed_at: aIsoUtc(new Date()) }),

    /** Deshace "completar". */
    reabrir: (id: string) => actualizar(id, { completed_at: null }),

    /** Borrado lógico: la fila se queda con deleted_at (regla 2). */
    borrar: (id: string) => actualizar(id, { deleted_at: aIsoUtc(new Date()) }),

    /** Número de elementos no borrados. */
    async count(): Promise<number> {
      const filas = await (await bd()).select<{ n: number }[]>(
        "SELECT COUNT(*) AS n FROM items WHERE deleted_at IS NULL",
      );
      return filas[0]?.n ?? 0;
    },

    /** Avisa cuando cambian los datos, desde cualquier ventana. Devuelve cómo dejar de escuchar. */
    alCambiar(callback: () => void): Promise<UnlistenFn> {
      return listen(EVENTO_CAMBIOS, callback);
    },
  },
};

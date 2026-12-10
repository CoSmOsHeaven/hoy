// src/data/repo.ts: única puerta de acceso a los datos (regla 6 de compatibilidad).
// La interfaz nunca habla con SQLite directamente; así, cuando llegue la
// sincronización, la cola de cambios se añade aquí sin tocar la interfaz.

import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import Database from "@tauri-apps/plugin-sql";
import { aIsoUtc } from "../core/fechas";
import { nuevoId } from "../core/ids";
import type { Item, NuevoItem } from "../core/item";
import { ajustesDesdeOpciones, opcionesDesdeAjustes, type Opciones } from "../core/opciones";
import { aManana, posponer } from "../core/posponer";
import { deRrule, siguienteOcurrencia } from "../core/repeticion";
import { filaAItem, valorASql } from "./filas";

/** Debe coincidir con URL_BD en src-tauri/src/basedatos.rs. */
const URL_BD = "sqlite:hoy.db";

/** Evento que se emite a todas las ventanas (y a Rust) tras cualquier escritura en items. */
const EVENTO_CAMBIOS = "items-cambiados";

/** Ídem para las opciones. Rust lo escucha para releerlas (src-tauri/src/programador.rs). */
const EVENTO_OPCIONES = "opciones-cambiadas";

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
function actualizar(
  id: string,
  campos: Partial<Pick<Item, "completed_at" | "deleted_at" | "snoozed_until" | "due_at" | "has_time" | "title" | "notes" | "important">>,
) {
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

    /** Completados (no borrados) desde una fecha: el historial de la pestaña Hechas. */
    async completadosDesde(desde: Date): Promise<Item[]> {
      const filas = await (await bd()).select<Record<string, unknown>[]>(
        "SELECT * FROM items WHERE deleted_at IS NULL AND completed_at >= $1 ORDER BY completed_at DESC",
        [aIsoUtc(desde)],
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

    async obtener(id: string): Promise<Item | null> {
      const filas = await (await bd()).select<Record<string, unknown>[]>("SELECT * FROM items WHERE id = $1", [id]);
      return filas[0] ? filaAItem(filas[0]) : null;
    },

    /**
     * Completa un elemento. Si se repite, crea la siguiente ocurrencia (una fila nueva:
     * la completada queda en el historial) y devuelve su id, para poder deshacerlo.
     */
    async completar(id: string): Promise<string | null> {
      const item = await repo.items.obtener(id);
      if (!item || item.completed_at || item.deleted_at) return null; // ya hecho (p. ej. desde el aviso y el panel)
      const ahora = new Date();
      await actualizar(id, { completed_at: aIsoUtc(ahora) });

      const regla = item.rrule ? deRrule(item.rrule) : null;
      if (!regla || !item.due_at) return null;
      const siguiente = await repo.items.crear({
        title: item.title,
        notes: item.notes,
        due_at: aIsoUtc(siguienteOcurrencia(regla, new Date(item.due_at), item.has_time, ahora)),
        has_time: item.has_time,
        important: item.important,
        insistent: item.insistent,
        rrule: item.rrule,
      });
      return siguiente.id;
    },

    /** Cambia el título o las notas (vista de detalle). */
    editar: (id: string, campos: Partial<Pick<Item, "title" | "notes" | "important">>) => actualizar(id, campos),

    /** +N min: vuelve a avisar dentro de N minutos sin cambiar su fecha. */
    posponer: (id: string, minutos: number) => actualizar(id, posponer(new Date(), minutos)),

    /** Pasa a mañana a la hora de "mañana" de las opciones. */
    async aManana(id: string): Promise<void> {
      const { horaManana } = await repo.opciones.leer();
      await actualizar(id, aManana(new Date(), horaManana));
    },

    /** Deshace "completar"; si se creó la siguiente ocurrencia, la borra. */
    async reabrir(id: string, siguienteId?: string | null): Promise<void> {
      if (siguienteId) await repo.items.borrar(siguienteId);
      await actualizar(id, { completed_at: null });
    },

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

  opciones: {
    async leer(): Promise<Opciones> {
      const filas = await (await bd()).select<{ key: string; value: string }[]>("SELECT key, value FROM settings");
      return opcionesDesdeAjustes(Object.fromEntries(filas.map((f) => [f.key, f.value])));
    },

    async guardar(opciones: Opciones): Promise<void> {
      const conexion = await bd();
      for (const [clave, valor] of Object.entries(ajustesDesdeOpciones(opciones))) {
        await conexion.execute(
          "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
          [clave, valor],
        );
      }
      await emit(EVENTO_OPCIONES);
    },

    alCambiar(callback: () => void): Promise<UnlistenFn> {
      return listen(EVENTO_OPCIONES, callback);
    },

    /**
     * Recuerda que el arranque al iniciar sesión ya se eligió, para que Rust no lo vuelva
     * a activar por defecto (src-tauri/src/arranque.rs). El estado real lo lleva macOS.
     */
    async recordarArranque(activo: boolean): Promise<void> {
      await (await bd()).execute(
        "INSERT INTO settings (key, value) VALUES ('arranque_auto', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [activo ? "1" : "0"],
      );
    },
  },
};

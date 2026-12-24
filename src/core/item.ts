/** Un elemento: tarea, recordatorio o nota según lo que lleve (ver docs/producto.md). */
export interface Item {
  id: string; // UUID v7
  title: string;
  notes: string | null;
  due_at: string | null; // ISO 8601 UTC; null = sin fecha (tarea)
  has_time: boolean;
  tz: string;
  important: boolean;
  insistent: boolean;
  rrule: string | null;
  /** Se repite y se ha movido: cuándo tocaba según su serie. null = sin mover (vale due_at). */
  series_due_at: string | null;
  series_has_time: boolean | null;
  /** Se repite: la ocurrencia de la que viene. */
  previous_id: string | null;
  snoozed_until: string | null;
  /** Preaviso: avisa también estos minutos antes de su hora. Sin hora no cuenta. */
  remind_before_min: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Lo que se puede indicar al crear un elemento; el resto lo rellena la app. */
export type NuevoItem = Pick<Item, "title"> &
  Partial<Pick<Item, "notes" | "due_at" | "has_time" | "important" | "insistent" | "rrule" | "previous_id" | "remind_before_min">>;

-- 001 · Esquema inicial: items y settings.
--
-- Reglas (docs/producto.md, "Reglas de compatibilidad futura"):
-- · Solo tipos que también existen en Postgres: TEXT y BOOLEAN.
-- · id = UUID v7 en texto, generado por la app (nunca autoincremental).
-- · Timestamps = texto ISO 8601 en UTC, p. ej. 2026-12-10T09:30:00.000Z.
--   En Postgres (Supabase) serán timestamptz con el mismo valor.
-- · Borrado lógico con deleted_at: las filas nunca se eliminan.

CREATE TABLE items (
  id            TEXT    PRIMARY KEY NOT NULL,      -- UUID v7
  title         TEXT    NOT NULL,                  -- texto sin la fecha ni el "!"
  notes         TEXT,                              -- Markdown
  due_at        TEXT,                              -- UTC; NULL = Bandeja
  has_time      BOOLEAN NOT NULL DEFAULT FALSE,    -- "mañana" vs "mañana a las 10"
  tz            TEXT    NOT NULL,                  -- zona IANA de creación, p. ej. Europe/Madrid
  important     BOOLEAN NOT NULL DEFAULT FALSE,    -- la marca "!"
  insistent     BOOLEAN NOT NULL DEFAULT FALSE,    -- repite el aviso hasta que actúes
  rrule         TEXT,                              -- iCal, p. ej. FREQ=WEEKLY;BYDAY=MO
  snoozed_until TEXT,                              -- UTC; próximo aviso si se pospuso
  completed_at  TEXT,                              -- UTC; NULL = pendiente
  created_at    TEXT    NOT NULL,                  -- UTC
  updated_at    TEXT    NOT NULL,                  -- UTC; cambia en cada modificación
  deleted_at    TEXT                               -- UTC; borrado lógico
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

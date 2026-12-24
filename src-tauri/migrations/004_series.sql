-- 004 · Series: mover una ocurrencia sin romper lo que se repite.
--
-- · series_due_at y series_has_time: cuándo tocaba esta ocurrencia según su serie, si se
--   ha movido (NULL = no se ha movido: vale due_at). La siguiente se calcula desde aquí.
-- · previous_id: la ocurrencia de la que viene. Al reabrir aquella, se sabe cuál sobra.

ALTER TABLE items ADD COLUMN series_due_at TEXT;       -- UTC
ALTER TABLE items ADD COLUMN series_has_time BOOLEAN;
ALTER TABLE items ADD COLUMN previous_id TEXT;         -- items.id

-- Lo que ya se repetía: la siguiente ocurrencia se creó justo al completar la anterior.
UPDATE items SET previous_id = (
  SELECT a.id FROM items a
  WHERE a.id <> items.id
    AND a.rrule = items.rrule
    AND a.title = items.title
    AND a.completed_at IS NOT NULL
    AND items.created_at >= a.completed_at
    AND items.created_at <= strftime('%Y-%m-%dT%H:%M:%fZ', a.completed_at, '+5 seconds')
  ORDER BY a.completed_at DESC
  LIMIT 1
)
WHERE rrule IS NOT NULL;

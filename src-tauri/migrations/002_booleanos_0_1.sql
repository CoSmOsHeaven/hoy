-- 002 · Booleanos como 0/1.
-- Hasta ahora el plugin SQL guardaba los booleanos de JS como texto ('true'/'false').
-- El repo ya los convierte a 0/1; esto normaliza las filas que se guardaron antes.

UPDATE items SET
  has_time  = CASE WHEN has_time  IN (1, '1', 'true') THEN 1 ELSE 0 END,
  important = CASE WHEN important IN (1, '1', 'true') THEN 1 ELSE 0 END,
  insistent = CASE WHEN insistent IN (1, '1', 'true') THEN 1 ELSE 0 END;

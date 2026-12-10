-- 003 · Avisos lanzados.
--
-- Estado local del dispositivo: qué se ha avisado ya y cuándo. Evita repetir avisos
-- al reiniciar la app y sirve para posponer y para el modo insistente (H4).
-- No se sincroniza: cada dispositivo avisa por su cuenta. Por eso no es una columna
-- de items (cambiarla movería updated_at y parecería una edición del usuario).

CREATE TABLE avisos_lanzados (
  item_id     TEXT PRIMARY KEY NOT NULL,  -- items.id
  notified_at TEXT NOT NULL               -- UTC; último aviso lanzado
);

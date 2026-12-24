-- 005 · Preaviso: "dentista mañana a las 10, avisa 30 min antes".
--
-- Minutos antes de su hora en los que se avisa también (NULL = solo a su hora). Cuándo se
-- avisó sigue en avisos_lanzados: con el último aviso basta para saber cuál de los dos falta.

ALTER TABLE items ADD COLUMN remind_before_min INTEGER;

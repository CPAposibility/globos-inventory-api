-- =====================================================================
-- tematicas-globales.sql
-- Convierte los "grupos" (Personajes, Eventos, Equipo de fútbol) en
-- TEMÁTICAS GLOBALES: ya no pertenecen a una sección, así que un
-- producto de CUALQUIER sección (CD-5, Arcos de globo, Globos de
-- personajes...) puede llevar la temática "Personajes", y la landing
-- puede mostrar todo lo de "Personajes" junto, sin importar la sección.
--
-- Cómo correrlo (desde la carpeta donde guardes este archivo):
--   psql "host=mxglobotesting.postgres.database.azure.com port=5432 dbname=Globos_base user=Admin_super1 sslmode=require" -f tematicas-globales.sql
--
-- IMPORTANTE: corre este archivo DESPUÉS de que el código nuevo esté
-- desplegado (push + palomita verde). El código viejo busca los grupos
-- por sección y, con este cambio, el formulario de CD-5 no encontraría
-- ninguno hasta que se despliegue la versión nueva.
-- =====================================================================

-- Si algún comando falla, psql se detiene ahí y no sigue con el resto.
-- Todo va en una transacción: si falla, no queda nada a medias.
\set ON_ERROR_STOP on

BEGIN;

-- =====================================================================
-- PARTE 1: La temática ya no depende de una sección
-- Función: permite que "id_seccion" quede vacío y lo deja vacío en las
-- 3 temáticas que ya existen (las que se crearon ligadas a CD-5).
-- Los productos NO se tocan: siguen apuntando a su temática por id_grupo.
-- =====================================================================
ALTER TABLE grupo ALTER COLUMN id_seccion DROP NOT NULL;
UPDATE grupo SET id_seccion = NULL;

-- =====================================================================
-- PARTE 2: El nombre de la temática debe ser único en TODA la base
-- Función: antes la regla era "único dentro de cada sección"; ahora que
-- las temáticas son globales, no puede haber dos "Personajes".
-- =====================================================================
ALTER TABLE grupo DROP CONSTRAINT grupo_id_seccion_nombre_key;
ALTER TABLE grupo ADD CONSTRAINT grupo_nombre_key UNIQUE (nombre);

-- =====================================================================
-- VERIFICACIÓN (se muestra al terminar)
--   1) Las 3 temáticas, con id_seccion vacío.
--   2) Cuántos productos tiene cada temática y de cuántas secciones distintas.
-- =====================================================================
SELECT id_grupo, nombre, orden, id_seccion FROM grupo ORDER BY orden;

SELECT g.nombre AS tematica,
       count(p.id_producto)            AS productos,
       count(DISTINCT p.id_seccion)    AS secciones
FROM grupo g
LEFT JOIN producto p ON p.id_grupo = g.id_grupo
GROUP BY g.id_grupo, g.nombre, g.orden
ORDER BY g.orden;

COMMIT;

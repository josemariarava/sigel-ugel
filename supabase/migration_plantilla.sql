-- ============================================================
-- PLANTILLA DE MIGRACIÓN - copiar a supabase/migrations/
-- Renombrar como: AAAAMMDDHHMMSS_descripcion_corta.sql
-- ============================================================
-- Descripción:
-- Fecha:
-- Autor:
--
-- Aplicar primero en LOCAL (Studio http://127.0.0.1:54323 o psql 127.0.0.1:54322).
-- Probar la app en http://localhost:5173.
-- Respaldar PRODUCCIÓN antes de aplicar.
-- Aplicar en el SQL Editor de producción dentro de BEGIN; ... COMMIT;
--
-- Rollback (si aplica):
--   -- escribir aquí el SQL para revertir el cambio
-- ============================================================

-- Ejemplo: agregar una columna de forma segura
-- ALTER TABLE public.asignaciones
--   ADD COLUMN IF NOT EXISTS observacion_interna TEXT;

-- Ejemplo: crear o reemplazar una función
-- CREATE OR REPLACE FUNCTION public.mi_funcion()
-- RETURNS INTEGER
-- LANGUAGE sql
-- AS $$
--   SELECT 1;
-- $$;

-- Ejemplo: otorgar permisos al rol autenticado
-- GRANT EXECUTE ON FUNCTION public.mi_funcion() TO authenticated;

-- Fin de la migración

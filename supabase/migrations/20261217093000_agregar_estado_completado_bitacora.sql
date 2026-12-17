-- ============================================================
-- Descripción: Permite el estado 'Completado' en public.bitacora.
--              La app (Bitácora / Actividades) ya ofrece y guarda
--              ese estado, pero el CHECK de la tabla no lo admitía.
-- Fecha: 2026-12-17
-- Autor: Equipo SIGEL
-- Rama/Requerimiento: feature/mejora-dashboard (subsanar bug Completado)
-- Riesgo: Bajo. Amplía los valores permitidos del CHECK; no borra ni
--         modifica datos existentes (todos cumplen la nueva definición).
--
-- Aplicar primero en LOCAL y probar la app.
-- Respaldar PRODUCCIÓN antes de aplicar.
-- Aplicar en el SQL Editor de producción dentro de BEGIN; ... COMMIT;
--
-- Rollback (solo si no existen registros con estado 'Completado';
-- si existen, primero reasignarlos p. ej. a 'Resuelto' o 'Cerrado'):
--   ALTER TABLE public.bitacora DROP CONSTRAINT IF EXISTS bitacora_estado_check;
--   ALTER TABLE public.bitacora
--     ADD CONSTRAINT bitacora_estado_check
--     CHECK (estado = ANY (ARRAY['Pendiente','En proceso','Resuelto','Cerrado']::text[]));
-- ============================================================

DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_constraintdef(c.oid)
    INTO v_def
  FROM pg_constraint c
  WHERE c.conrelid = 'public.bitacora'::regclass
    AND c.conname = 'bitacora_estado_check';

  IF v_def IS NULL THEN
    ALTER TABLE public.bitacora
      ADD CONSTRAINT bitacora_estado_check
      CHECK (estado = ANY (ARRAY['Pendiente','En proceso','Resuelto','Completado','Cerrado']::text[]));
  ELSIF v_def NOT LIKE '%Completado%' THEN
    ALTER TABLE public.bitacora
      DROP CONSTRAINT bitacora_estado_check;
    ALTER TABLE public.bitacora
      ADD CONSTRAINT bitacora_estado_check
      CHECK (estado = ANY (ARRAY['Pendiente','En proceso','Resuelto','Completado','Cerrado']::text[]));
  END IF;
END $$;

-- Verificación (ejecutar aparte si se desea):
-- SELECT pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'public.bitacora'::regclass
--   AND conname = 'bitacora_estado_check';

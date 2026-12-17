-- ============================================================
-- Descripción: Normaliza equipos con condición 'Malo' y estado 'Activo'
--              a estado 'Inactivo' y agrega una restricción para impedir
--              que vuelva a ocurrir.
-- Fecha: 2026-12-17
-- Autor: Equipo SIGEL
-- Rama/Requerimiento: feature/mejora-dashboard (calidad de datos)
-- Riesgo: Bajo. Solo actualiza equipos no-tóner con condición 'Malo' y
--         estado 'Activo' que no tengan asignación activa. No modifica
--         el caso intencional 'Dado de Baja' + 'Malo' ni tóners.
--
-- Aplicar primero en LOCAL y probar la app.
-- Respaldar PRODUCCIÓN antes de aplicar.
-- Aplicar en producción dentro de una transacción (BEGIN; ... COMMIT;).
--
-- Rollback:
--   ALTER TABLE public.bienes DROP CONSTRAINT IF EXISTS bienes_malo_no_activo;
--   UPDATE public.bienes SET estado = 'Activo'
--   WHERE id IN ( ... ); -- solo si se requiere revertir los datos
-- ============================================================

UPDATE public.bienes b
SET estado = 'Inactivo'
WHERE b.tipo_equipo NOT IN ('Tóner', 'Contenedor de Tóner (Residuo)')
  AND b.condicion = 'Malo'
  AND b.estado = 'Activo'
  AND NOT EXISTS (
    SELECT 1
    FROM public.asignaciones a
    WHERE a.bien_id = b.id
      AND a.estado_asignacion = 'Activo'
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.bienes'::regclass
      AND conname = 'bienes_malo_no_activo'
  ) THEN
    ALTER TABLE public.bienes
      ADD CONSTRAINT bienes_malo_no_activo
      CHECK (
        tipo_equipo IN ('Tóner', 'Contenedor de Tóner (Residuo)')
        OR condicion IS DISTINCT FROM 'Malo'
        OR estado IS DISTINCT FROM 'Activo'
      );
  END IF;
END $$;

-- Verificación sugerida:
-- SELECT
--   count(*) FILTER (WHERE condicion = 'Malo' AND estado = 'Activo') AS malo_activo,
--   count(*) FILTER (WHERE condicion = 'Malo' AND estado = 'Inactivo') AS malo_inactivo,
--   count(*) FILTER (WHERE condicion = 'Malo' AND estado = 'Dado de Baja') AS malo_baja
-- FROM public.bienes
-- WHERE tipo_equipo NOT IN ('Tóner', 'Contenedor de Tóner (Residuo)');
--
-- SELECT pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'public.bienes'::regclass
--   AND conname = 'bienes_malo_no_activo';

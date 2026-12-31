ALTER TABLE public.asignaciones
    ADD COLUMN IF NOT EXISTS usuario_efectivo text;

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'asignaciones_usuario_efectivo_valid_length'
          AND conrelid = 'public.asignaciones'::regclass
    ) THEN
        ALTER TABLE public.asignaciones
            ADD CONSTRAINT asignaciones_usuario_efectivo_valid_length
            CHECK (
                usuario_efectivo IS NULL
                OR char_length(btrim(usuario_efectivo)) BETWEEN 1 AND 150
            );
    END IF;
END;
$migration$;

CREATE OR REPLACE FUNCTION public.sync_usuario_efectivo_acta_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE public.actas_asignacion_detalle
    SET asignacion_snapshot = COALESCE(asignacion_snapshot, '{}'::jsonb)
        || jsonb_build_object('usuario_efectivo', NEW.usuario_efectivo)
    WHERE asignacion_id = NEW.id;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS asignaciones_sync_usuario_efectivo_snapshot ON public.asignaciones;
CREATE TRIGGER asignaciones_sync_usuario_efectivo_snapshot
AFTER UPDATE OF usuario_efectivo ON public.asignaciones
FOR EACH ROW
WHEN (OLD.usuario_efectivo IS DISTINCT FROM NEW.usuario_efectivo)
EXECUTE FUNCTION public.sync_usuario_efectivo_acta_snapshot();

CREATE OR REPLACE FUNCTION public.crear_asignacion_lote(
    p_bien_ids uuid[],
    p_persona_id uuid,
    p_persona_origen_id uuid,
    p_ambiente_id uuid,
    p_fecha_asignacion date,
    p_ubicacion_detalle text,
    p_documento_referencia text,
    p_motivo text,
    p_observaciones text,
    p_usuario_efectivo text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_resultado jsonb;
    v_acta_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Se requiere una sesión autenticada para crear la asignación';
    END IF;

    v_resultado := public.crear_asignacion_lote(
        p_bien_ids,
        p_persona_id,
        p_persona_origen_id,
        p_ambiente_id,
        p_fecha_asignacion,
        p_ubicacion_detalle,
        p_documento_referencia,
        p_motivo,
        p_observaciones
    );

    v_acta_id := (v_resultado ->> 'acta_id')::uuid;

    UPDATE public.asignaciones
    SET usuario_efectivo = NULLIF(btrim(p_usuario_efectivo), '')
    WHERE acta_id = v_acta_id;

    RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_usuario_efectivo_acta_snapshot() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crear_asignacion_lote(
    uuid[], uuid, uuid, uuid, date, text, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_asignacion_lote(
    uuid[], uuid, uuid, uuid, date, text, text, text, text, text
) TO authenticated;

NOTIFY pgrst, 'reload schema';

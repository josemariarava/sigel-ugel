BEGIN;

CREATE TABLE IF NOT EXISTS public.actas_asignacion (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    numero_acta text NOT NULL UNIQUE,
    fecha_asignacion date NOT NULL,
    fecha_emision date,
    persona_id uuid REFERENCES public.personas(id) ON DELETE SET NULL,
    persona_origen_id uuid REFERENCES public.personas(id) ON DELETE SET NULL,
    persona_snapshot jsonb NOT NULL,
    persona_origen_snapshot jsonb NOT NULL,
    ambiente_id uuid REFERENCES public.ambientes(id) ON DELETE SET NULL,
    ubicacion_detalle text,
    documento_referencia text,
    motivo text,
    observaciones text,
    acta_url text,
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_by_email text,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.actas_asignacion
    ADD COLUMN IF NOT EXISTS fecha_emision date;

CREATE TABLE IF NOT EXISTS public.actas_asignacion_detalle (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    acta_id uuid NOT NULL REFERENCES public.actas_asignacion(id) ON DELETE RESTRICT,
    asignacion_id uuid REFERENCES public.asignaciones(id) ON DELETE SET NULL,
    bien_id uuid REFERENCES public.bienes(id) ON DELETE SET NULL,
    bien_snapshot jsonb NOT NULL,
    asignacion_snapshot jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (acta_id, asignacion_id)
);

ALTER TABLE public.actas_asignacion_detalle
    DROP CONSTRAINT IF EXISTS actas_asignacion_detalle_acta_id_fkey;
ALTER TABLE public.actas_asignacion_detalle
    ADD CONSTRAINT actas_asignacion_detalle_acta_id_fkey
    FOREIGN KEY (acta_id)
    REFERENCES public.actas_asignacion(id)
    ON DELETE RESTRICT;

ALTER TABLE public.asignaciones
    ADD COLUMN IF NOT EXISTS acta_id uuid,
    ADD COLUMN IF NOT EXISTS acta_origen_id uuid,
    ADD COLUMN IF NOT EXISTS numero_acta_origen text,
    ADD COLUMN IF NOT EXISTS numero_acta_devolucion text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.asignaciones'::regclass
          AND conname = 'asignaciones_acta_id_fkey'
    ) THEN
        ALTER TABLE public.asignaciones
            ADD CONSTRAINT asignaciones_acta_id_fkey
            FOREIGN KEY (acta_id)
            REFERENCES public.actas_asignacion(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.asignaciones'::regclass
          AND conname = 'asignaciones_acta_origen_id_fkey'
    ) THEN
        ALTER TABLE public.asignaciones
            ADD CONSTRAINT asignaciones_acta_origen_id_fkey
            FOREIGN KEY (acta_origen_id)
            REFERENCES public.actas_asignacion(id)
            ON DELETE SET NULL;
    END IF;
END;
$$;

ALTER TABLE public.asignaciones
    DROP CONSTRAINT IF EXISTS asignaciones_numero_acta_key;

CREATE INDEX IF NOT EXISTS idx_asignaciones_acta_id
    ON public.asignaciones(acta_id);
CREATE INDEX IF NOT EXISTS idx_asignaciones_acta_origen_id
    ON public.asignaciones(acta_origen_id);
CREATE INDEX IF NOT EXISTS idx_asignaciones_numero_acta
    ON public.asignaciones(numero_acta);
CREATE INDEX IF NOT EXISTS idx_actas_asignacion_detalle_acta_id
    ON public.actas_asignacion_detalle(acta_id);

ALTER TABLE public.actas_asignacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.actas_asignacion_detalle ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS authenticated_select_actas_asignacion ON public.actas_asignacion;
CREATE POLICY authenticated_select_actas_asignacion ON public.actas_asignacion
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS authenticated_update_acta_path ON public.actas_asignacion;
CREATE POLICY authenticated_update_acta_path ON public.actas_asignacion
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS authenticated_select_actas_asignacion_detalle ON public.actas_asignacion_detalle;
CREATE POLICY authenticated_select_actas_asignacion_detalle ON public.actas_asignacion_detalle
    FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.actas_asignacion FROM anon, PUBLIC;
REVOKE ALL ON public.actas_asignacion_detalle FROM anon, PUBLIC;
REVOKE ALL ON public.actas_asignacion FROM authenticated;
REVOKE ALL ON public.actas_asignacion_detalle FROM authenticated;
GRANT SELECT ON public.actas_asignacion TO authenticated;
GRANT UPDATE (acta_url, fecha_emision) ON public.actas_asignacion TO authenticated;
GRANT SELECT ON public.actas_asignacion_detalle TO authenticated;

CREATE OR REPLACE FUNCTION public.crear_asignacion_lote(
    p_bien_ids uuid[],
    p_persona_id uuid,
    p_persona_origen_id uuid,
    p_ambiente_id uuid,
    p_fecha_asignacion date,
    p_ubicacion_detalle text,
    p_documento_referencia text,
    p_motivo text,
    p_observaciones text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_persona public.personas%ROWTYPE;
    v_persona_origen public.personas%ROWTYPE;
    v_bien public.bienes%ROWTYPE;
    v_personas_correo_usuario uuid[];
    v_acta_id uuid;
    v_asignacion_id uuid;
    v_numero_acta text;
    v_anio integer;
    v_correlativo integer;
    v_ambiente_nombre text;
    v_piso_nombre text;
    v_procesados integer := 0;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Se requiere una sesión autenticada para crear la asignación';
    END IF;

    IF p_fecha_asignacion IS NULL THEN
        RAISE EXCEPTION 'La fecha de asignación es obligatoria';
    END IF;

    IF p_persona_id IS NULL OR p_persona_origen_id IS NULL THEN
        RAISE EXCEPTION 'El responsable y quien entrega son obligatorios';
    END IF;

    IF p_bien_ids IS NULL OR cardinality(p_bien_ids) = 0 THEN
        RAISE EXCEPTION 'Seleccione al menos un bien';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(p_bien_ids) AS selected(id)
        GROUP BY selected.id
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'La selección contiene bienes duplicados';
    END IF;

    SELECT *
    INTO v_persona
    FROM public.personas
    WHERE id = p_persona_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El responsable seleccionado ya no existe';
    END IF;

    SELECT *
    INTO v_persona_origen
    FROM public.personas
    WHERE id = p_persona_origen_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quien entrega seleccionado ya no existe';
    END IF;

    IF NULLIF(btrim(v_persona.dni), '') IS NULL
       OR NULLIF(btrim(v_persona.cargo), '') IS NULL
       OR NULLIF(btrim(v_persona.nombres), '') IS NULL
       OR NULLIF(btrim(v_persona.apellidos), '') IS NULL THEN
        RAISE EXCEPTION 'El responsable debe tener nombre, DNI y cargo registrados';
    END IF;

    IF NULLIF(btrim(v_persona_origen.dni), '') IS NULL
       OR NULLIF(btrim(v_persona_origen.cargo), '') IS NULL
       OR NULLIF(btrim(v_persona_origen.nombres), '') IS NULL
       OR NULLIF(btrim(v_persona_origen.apellidos), '') IS NULL THEN
        RAISE EXCEPTION 'Quien entrega debe tener nombre, DNI y cargo registrados';
    END IF;

    SELECT array_agg(id)
    INTO v_personas_correo_usuario
    FROM public.personas
    WHERE lower(email) = lower(auth.jwt() ->> 'email');

    IF cardinality(v_personas_correo_usuario) > 1 THEN
        RAISE EXCEPTION 'El correo del usuario aparece en más de una persona; revise el padrón';
    END IF;

    IF cardinality(v_personas_correo_usuario) = 1
       AND p_persona_origen_id <> v_personas_correo_usuario[1] THEN
        RAISE EXCEPTION 'Quien entrega debe coincidir con la persona asociada al usuario autenticado';
    END IF;

    IF p_ambiente_id IS NOT NULL THEN
        SELECT ambiente.nombre, piso.nombre
        INTO v_ambiente_nombre, v_piso_nombre
        FROM public.ambientes AS ambiente
        LEFT JOIN public.pisos AS piso ON piso.id = ambiente.piso_id
        WHERE ambiente.id = p_ambiente_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'El ambiente seleccionado ya no existe';
        END IF;
    END IF;

    v_anio := extract(year FROM p_fecha_asignacion)::integer;
    v_correlativo := public.siguiente_acta(v_anio);
    v_numero_acta := lpad(
        v_correlativo::text,
        greatest(4, length(v_correlativo::text)),
        '0'
    ) || '-' || v_anio::text;

    INSERT INTO public.actas_asignacion (
        numero_acta,
        fecha_asignacion,
        persona_id,
        persona_origen_id,
        persona_snapshot,
        persona_origen_snapshot,
        ambiente_id,
        ubicacion_detalle,
        documento_referencia,
        motivo,
        observaciones,
        created_by,
        created_by_email
    )
    VALUES (
        v_numero_acta,
        p_fecha_asignacion,
        p_persona_id,
        p_persona_origen_id,
        jsonb_build_object(
            'id', v_persona.id,
            'nombres', v_persona.nombres,
            'apellidos', v_persona.apellidos,
            'dni', v_persona.dni,
            'cargo', v_persona.cargo,
            'email', v_persona.email
        ),
        jsonb_build_object(
            'id', v_persona_origen.id,
            'nombres', v_persona_origen.nombres,
            'apellidos', v_persona_origen.apellidos,
            'dni', v_persona_origen.dni,
            'cargo', v_persona_origen.cargo,
            'email', v_persona_origen.email
        ),
        p_ambiente_id,
        NULLIF(btrim(p_ubicacion_detalle), ''),
        NULLIF(btrim(p_documento_referencia), ''),
        NULLIF(btrim(p_motivo), ''),
        NULLIF(btrim(p_observaciones), ''),
        auth.uid(),
        NULLIF(auth.jwt() ->> 'email', '')
    )
    RETURNING id INTO v_acta_id;

    FOR v_bien IN
        SELECT bien.*
        FROM public.bienes AS bien
        WHERE bien.id = ANY(p_bien_ids)
        ORDER BY bien.id
        FOR UPDATE
    LOOP
        IF v_bien.condicion = 'Chatarra' THEN
            RAISE EXCEPTION 'El bien % está marcado como Chatarra', v_bien.codigo_patrimonial;
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.asignaciones AS existente
            WHERE existente.bien_id = v_bien.id
              AND existente.estado_asignacion = 'Activo'
        ) THEN
            RAISE EXCEPTION 'El bien % ya tiene una asignación activa', v_bien.codigo_patrimonial;
        END IF;

        INSERT INTO public.asignaciones (
            bien_id,
            persona_id,
            ambiente_id,
            fecha_asignacion,
            observaciones,
            ubicacion_detalle,
            estado_asignacion,
            asignacion_activa,
            documento_referencia,
            persona_origen_id,
            motivo,
            numero_acta,
            acta_id
        )
        VALUES (
            v_bien.id,
            p_persona_id,
            p_ambiente_id,
            p_fecha_asignacion,
            NULLIF(btrim(p_observaciones), ''),
            NULLIF(btrim(p_ubicacion_detalle), ''),
            'Activo',
            true,
            NULLIF(btrim(p_documento_referencia), ''),
            p_persona_origen_id,
            NULLIF(btrim(p_motivo), ''),
            v_numero_acta,
            v_acta_id
        )
        RETURNING id INTO v_asignacion_id;

        INSERT INTO public.actas_asignacion_detalle (
            acta_id,
            asignacion_id,
            bien_id,
            bien_snapshot,
            asignacion_snapshot
        )
        VALUES (
            v_acta_id,
            v_asignacion_id,
            v_bien.id,
            jsonb_build_object(
                'tipo_equipo', v_bien.tipo_equipo,
                'marca', v_bien.marca,
                'modelo', v_bien.modelo,
                'codigo_patrimonial', v_bien.codigo_patrimonial,
                'serie', v_bien.serie,
                'condicion', v_bien.condicion,
                'color', v_bien.color,
                'codigo_ti', v_bien.codigo_ti
            ),
            jsonb_build_object(
                'fecha_asignacion', p_fecha_asignacion,
                'ambiente_nombre', v_ambiente_nombre,
                'piso_nombre', v_piso_nombre,
                'ubicacion_detalle', NULLIF(btrim(p_ubicacion_detalle), ''),
                'documento_referencia', NULLIF(btrim(p_documento_referencia), ''),
                'motivo', NULLIF(btrim(p_motivo), ''),
                'observaciones', NULLIF(btrim(p_observaciones), '')
            )
        );

        v_procesados := v_procesados + 1;
    END LOOP;

    IF v_procesados <> cardinality(p_bien_ids) THEN
        RAISE EXCEPTION 'Uno o más bienes seleccionados ya no existen';
    END IF;

    RETURN jsonb_build_object(
        'acta_id', v_acta_id,
        'numero_acta', v_numero_acta,
        'cantidad_bienes', v_procesados
    );
END;
$$;

REVOKE ALL ON FUNCTION public.crear_asignacion_lote(
    uuid[], uuid, uuid, uuid, date, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_asignacion_lote(
    uuid[], uuid, uuid, uuid, date, text, text, text, text
) TO authenticated;

COMMIT;

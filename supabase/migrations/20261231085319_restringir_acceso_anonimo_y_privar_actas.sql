BEGIN;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.siguiente_acta(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.incrementar_veces_asignado(uuid) TO authenticated;

DO $$
BEGIN
    IF to_regclass('public.correlativos_actas') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON public.correlativos_actas FROM authenticated';
    END IF;

    IF to_regclass('public.actas_asignacion') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON public.actas_asignacion FROM authenticated';
        EXECUTE 'GRANT SELECT ON public.actas_asignacion TO authenticated';
        EXECUTE 'GRANT UPDATE (acta_url, fecha_emision) ON public.actas_asignacion TO authenticated';
    END IF;

    IF to_regclass('public.actas_asignacion_detalle') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON public.actas_asignacion_detalle FROM authenticated';
        EXECUTE 'GRANT SELECT ON public.actas_asignacion_detalle TO authenticated';
    END IF;
END;
$$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE EXECUTE ON FUNCTIONS FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE EXECUTE ON FUNCTIONS FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $$
DECLARE
    target record;
    existing_policy record;
BEGIN
    FOR target IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> 'correlativos_actas'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target.tablename);

        FOR existing_policy IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = target.tablename
              AND (
                  roles @> ARRAY['public']::name[]
                  OR roles @> ARRAY['anon']::name[]
              )
        LOOP
            EXECUTE format(
                'DROP POLICY %I ON public.%I',
                existing_policy.policyname,
                target.tablename
            );
        END LOOP;

        EXECUTE format(
            'DROP POLICY IF EXISTS authenticated_access_all ON public.%I',
            target.tablename
        );
        EXECUTE format(
            'CREATE POLICY authenticated_access_all ON public.%I '
            'FOR ALL TO authenticated USING (true) WITH CHECK (true)',
            target.tablename
        );
    END LOOP;
END;
$$;

DO $$
DECLARE
    existing_policy record;
BEGIN
    FOR existing_policy IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND EXISTS (
              SELECT 1
              FROM unnest(roles) AS role_name
              WHERE role_name::text IN ('anon', 'public')
          )
          AND (
              COALESCE(qual, '') || ' ' || COALESCE(with_check, '')
          ) ILIKE '%actas%'
    LOOP
        EXECUTE format(
            'DROP POLICY %I ON storage.objects',
            existing_policy.policyname
        );
    END LOOP;
END;
$$;

DROP POLICY IF EXISTS actas_select_anon ON storage.objects;
DROP POLICY IF EXISTS actas_insert_anon ON storage.objects;
DROP POLICY IF EXISTS actas_update_anon ON storage.objects;
DROP POLICY IF EXISTS actas_objects_select_authenticated ON storage.objects;
DROP POLICY IF EXISTS actas_objects_insert_authenticated ON storage.objects;
DROP POLICY IF EXISTS actas_objects_update_authenticated ON storage.objects;

CREATE POLICY actas_objects_select_authenticated
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'actas');

CREATE POLICY actas_objects_insert_authenticated
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'actas');

CREATE POLICY actas_objects_update_authenticated
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'actas')
    WITH CHECK (bucket_id = 'actas');

DO $$
BEGIN
    UPDATE storage.buckets
    SET public = false
    WHERE id = 'actas';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el bucket actas en storage.buckets';
    END IF;
END;
$$;

COMMIT;

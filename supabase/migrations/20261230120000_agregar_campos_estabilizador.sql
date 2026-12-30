BEGIN;

ALTER TABLE public.bienes
    ADD COLUMN IF NOT EXISTS capacidad text,
    ADD COLUMN IF NOT EXISTS numero_salidas integer,
    ADD COLUMN IF NOT EXISTS voltaje_proteccion text;

ALTER TABLE public.compras_equipos_detalles
    ADD COLUMN IF NOT EXISTS capacidad text,
    ADD COLUMN IF NOT EXISTS numero_salidas integer,
    ADD COLUMN IF NOT EXISTS voltaje_proteccion text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bienes_numero_salidas_no_negativo'
    ) THEN
        ALTER TABLE public.bienes
            ADD CONSTRAINT bienes_numero_salidas_no_negativo
            CHECK (numero_salidas IS NULL OR numero_salidas >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'compras_equipos_detalles_numero_salidas_no_negativo'
    ) THEN
        ALTER TABLE public.compras_equipos_detalles
            ADD CONSTRAINT compras_equipos_detalles_numero_salidas_no_negativo
            CHECK (numero_salidas IS NULL OR numero_salidas >= 0);
    END IF;
END $$;

COMMIT;

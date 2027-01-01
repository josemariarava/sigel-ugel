# Migraciones aplicadas

Registro manual de migraciones ejecutadas. Anotar cada una al aplicarla en producción.

| Fecha | Archivo | Entorno | Resultado | Notas |
|---|---|---|---|---|
| 2026-12-16 | (base inicial restaurada desde respaldo) | Local | OK | Esquema y datos copiados; no es una migración |
| 2026-12-17 | `20261217093000_agregar_estado_completado_bitacora.sql` | Local + Producción | OK | Aplicada en producción el 2026-12-17 |
| 2026-12-17 | `20261217145810_normalizar_bienes_malo_activo.sql` | Local + Producción | OK | 10 equipos `Malo`/`Activo` → `Inactivo`; restricción `bienes_malo_no_activo` creada. Aplicada en producción el 2026-12-17 |
| 2026-12-30 | `20261230120000_agregar_campos_estabilizador.sql` | Local + Producción | OK | Campos `capacidad`, `numero_salidas` y `voltaje_proteccion` en `bienes` y `compras_equipos_detalles`, más constraints `*_numero_salidas_no_negativo`. Aplicada en producción el 2026-12-30 |
| 2026-12-31 | `20261231085319_restringir_acceso_anonimo_y_privar_actas.sql` | Local (versión previa) | OK | La versión previa se aplicó como `supabase_admin`. La versión corregida elimina sus privilegios predeterminados; pendiente de ejecutar después de desplegar el cliente con URLs firmadas |
| 2026-12-31 | `20261231090800_crear_actas_asignacion_multiple.sql` | Local + Producción | OK | Acta compartida, snapshots por bien, fecha de emisión persistida, trazabilidad de traslados y número de devolución; aplicada en producción el 2026-12-31 |
| 2026-12-31 | `20261231130000_agregar_usuario_efectivo_asignaciones.sql` | Local + Producción | OK | Usuario efectivo opcional (máx. 150 caracteres), separado del responsable institucional; sincroniza snapshots y conserva la RPC anterior; aplicada en producción el 2026-12-31 |

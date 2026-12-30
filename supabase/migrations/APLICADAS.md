# Migraciones aplicadas

Registro manual de migraciones ejecutadas. Anotar cada una al aplicarla en producción.

| Fecha | Archivo | Entorno | Resultado | Notas |
|---|---|---|---|---|
| 2026-12-16 | (base inicial restaurada desde respaldo) | Local | OK | Esquema y datos copiados; no es una migración |
| 2026-12-17 | `20261217093000_agregar_estado_completado_bitacora.sql` | Local + Producción | OK | Aplicada en producción el 2026-12-17 |
| 2026-12-17 | `20261217145810_normalizar_bienes_malo_activo.sql` | Local + Producción | OK | 10 equipos `Malo`/`Activo` → `Inactivo`; restricción `bienes_malo_no_activo` creada. Aplicada en producción el 2026-12-17 |
| 2026-12-30 | `20261230120000_agregar_campos_estabilizador.sql` | Local + Producción | OK | Campos `capacidad`, `numero_salidas` y `voltaje_proteccion` en `bienes` y `compras_equipos_detalles`, más constraints `*_numero_salidas_no_negativo`. Aplicada en producción el 2026-12-30 |

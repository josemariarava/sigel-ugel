# Migraciones de base de datos

Esta carpeta guarda **todos los cambios de estructura** de la base de datos:
tablas, columnas, índices, funciones, triggers, vistas y políticas RLS.

Regla principal: **ningún cambio de base de datos se hace solo "a mano" en producción**.
Primero se prueba en local, se guarda aquí como archivo SQL y luego se aplica a producción
de forma controlada.

## Nombre de los archivos

```
AAAAMMDDHHMMSS_descripcion_corta.sql
```

Ejemplos:

```
20261216120000_agregar_observacion_asignaciones.sql
20261217103000_crear_funcion_reporte_toners.sql
```

La plantilla base está en `supabase/migration_plantilla.sql`.
Copia ese archivo aquí, renómbralo con la fecha/hora y escribe el SQL real.

## Flujo obligatorio

1. **Crear la rama de trabajo**
   ```powershell
   git switch -c feature/mi-cambio
   ```

2. **Aplicar el SQL en local**
   - Studio local: http://127.0.0.1:54323
   - O con `psql`/Docker contra `127.0.0.1:54322`.
   - Guardar el mismo SQL en `supabase/migrations/<timestamp>_<nombre>.sql`.

3. **Probar en local**
   - Probar la app en http://localhost:5173.
   - Verificar consultas, triggers y políticas afectadas.
   - Confirmar que `correlativos_actas` y los datos de prueba no se alteran por accidente.

4. **Respaldar producción antes de aplicar**
   - Crear un respaldo nuevo de Supabase producción o confirmar el backup del día.
   - No aplicar nada sin respaldo.

5. **Aplicar en producción**
   - Antes de ejecutar la migración de seguridad, confirma que `postgres` sea propietario de las
     tablas públicas que modificará:

   ```sql
   SELECT tablename, tableowner
   FROM pg_tables
   WHERE schemaname = 'public'
     AND tablename <> 'correlativos_actas'
     AND tableowner <> current_user;
   ```

   - Si devuelve filas, no continúes: `postgres` no puede habilitar RLS ni cambiar políticas en
     tablas de otro propietario. Revisa esos propietarios antes de aplicar la migración.
   - Abrir el SQL Editor de Supabase producción.
   - Ejecutar el contenido de la migración dentro de una transacción:

   ```sql
   BEGIN;
   -- contenido de la migración
   COMMIT;
   ```

   - Si falla, ejecutar `ROLLBACK;`.
   - Verificar que la columna/función/trigger existe.
   - La migración `20261231085319_restringir_acceso_anonimo_y_privar_actas.sql` modifica los
     privilegios predeterminados de `postgres`, pero no los del rol interno `supabase_admin`.
     Ejecútala en SQL Editor como `postgres`. Si devuelve un error, confirma que la transacción
     quedó revertida y no continúes con el despliegue del cliente.

6. **Desplegar el código**
   - Mergear la rama a `main` (idealmente mediante Pull Request).
   - Vercel despliega producción automáticamente.
   - Para cambios compatibles, aplica primero la migración y luego despliega el código.
   - Excepción para la mejora de actas: aplica primero las migraciones de estructura
     `20261231090800_crear_actas_asignacion_multiple.sql` y
     `20261231130000_agregar_usuario_efectivo_asignaciones.sql`, despliega el cliente con URLs
     firmadas y **solo después** ejecuta
     `20261231085319_restringir_acceso_anonimo_y_privar_actas.sql`. Esta última vuelve privado
     el bucket `actas`; ejecutarla antes del cliente nuevo rompe la lectura de actas en la versión
     actual de producción, que usa URLs públicas.

7. **Registrar la migración**
   - Anotarla en `APLICADAS.md` con fecha y entorno.

## Buenas prácticas

- Usar `IF NOT EXISTS` para tablas/columnas/índices.
- Usar `CREATE OR REPLACE` para funciones y vistas.
- Evitar `DROP` o renombres que rompan el código que ya está en producción.
- Para cambios destructivos, hacerlo en dos fases:
  1. Agregar lo nuevo y desplegar código que lo use.
  2. En una migración posterior, eliminar lo viejo.
- Las migraciones llevan **estructura y lógica**, no datos de prueba.
- Si hace falta rellenar datos existentes (backfill), incluirlo en el SQL de la migración.
- Nunca copiar datos locales ni `correlativos_actas` a producción.

## Sobre `supabase db push`

Por ahora **no usar** `supabase db push` contra producción. La base local fue restaurada
desde un dump, no desde un historial de migraciones del CLI. Más adelante se puede
configurar un "baseline" y automatizar; mientras tanto, la aplicación manual con respaldo
y transacción es lo más seguro.

# Desarrollo local UGEL 2026

Entorno local para desarrollar y probar **sin tocar producción (Vercel + Supabase nube)**.

## Arquitectura

| Pieza | Dónde | Puerto | Uso |
|---|---|---|---|
| App React (Vite) | Tu PC | 5173 | Se conecta solo al Supabase local |
| Supabase local (Docker) | Contenedores Docker | 54321 API / 54322 BD / 54323 Studio | Auth, API REST, Storage, Realtime |
| `respaldo_ugel_validacion` | PostgreSQL 18 (servicio Windows) | 5432 | Fuente verificada de solo lectura |
| Producción | Vercel + Supabase nube | — | Intacta |

La app usa `@supabase/supabase-js`, por eso necesita los servicios de Supabase (no se conecta directo a PostgreSQL). Docker solo hospeda esos servicios en tu PC.

## Uso diario

```powershell
# 1. Levantar Supabase local (si no está corriendo)
npx supabase start

# 2. Levantar la app (usa automáticamente client/.env.development.local)
cd client
npm run dev
```

- App: http://localhost:5173
- Studio local: http://localhost:54323
- API local: http://127.0.0.1:54321

Para detener Supabase sin borrar datos: `npx supabase stop` (no usar `--no-backup`).

## Usuarios de prueba (solo existen en local)

| Correo | Contraseña |
|---|---|
| `admin@local.test` | `UguelLocal2026!` |
| `operador@local.test` | `UguelLocal2026!` |

## Protección contra producción

- `client/.env.development.local` apunta a `http://127.0.0.1:54321` y tiene prioridad sobre `client/.env` en desarrollo. Está ignorado por Git.
- `client/src/lib/supabaseClient.js` bloquea el arranque en desarrollo si `VITE_SUPABASE_URL` no es local.
- `client/.env` y las variables de Vercel no se modificaron.
- Los usuarios reales de producción no se copiaron.

## Datos y correlativos

- Se copió el esquema y los datos de `public` (21 tablas, 225 bienes, 13 asignaciones, etc.) más el bucket `actas` y sus políticas de Storage.
- `correlativos_actas` quedó en `2026 / 44`, así que la siguiente acta local será `0045-2026`.
- Los PDF antiguos no se copiaron: las URLs antiguas (`acta_url`) siguen apuntando a producción (solo lectura si hay internet). Los PDF nuevos se generan y suben al Storage local.
- Las pruebas consumen correlativos locales. Nunca copiar datos locales ni `correlativos_actas` a producción.

## Flujo de ramas y Vercel

- `main` = producción. Solo recibe cambios ya probados (idealmente por Pull Request).
- `dev` = rama de integración para el trabajo diario.
- Cada mejora se trabaja en una rama creada desde `dev`:
  ```powershell
  git switch dev
  git switch -c feature/mi-cambio
  ```
- Flujo recomendado: `feature/...` → `dev` → `main`.
- Al hacer push de una rama distinta de `main`, Vercel no despliega (ver configuración actual abajo).
- Al hacer merge a `main`, Vercel despliega producción automáticamente.

### Configuración actual de Vercel (2026-12-16)

- **Ignored Build Step:** `Only build production` (configurado en Vercel).
  - Push a `dev` o `feature/...`: build cancelado, no se genera preview, producción intacta.
  - Push/merge a `main`: deploy normal de producción.
- **Production Branch:** `main`.
- Los builds cancelados cuentan en la cuota diaria de deployments de Vercel (sin impacto para el uso normal).

### Cuándo crear un Supabase de staging

Solo si más adelante se necesita una URL de preview con datos (compartir avances, probar desde
otro dispositivo o validar interfaz antes de mergear). En ese caso:

1. Crear un segundo proyecto Supabase gratuito (`ugel-staging`).
2. Restaurar ahí el respaldo (sin usuarios reales).
3. En Vercel → Environment Variables, configurar **Preview** con las credenciales de staging.
4. En Vercel → Ignored Build Step, cambiar a `Only build pre-production` para que las ramas
   generen preview contra staging.
5. Mantener **Production** apuntando siempre al Supabase de producción.

## Cambios de base de datos (migraciones)

Todo cambio de estructura (tablas, columnas, índices, funciones, triggers, vistas, políticas RLS)
debe guardarse como archivo SQL en `supabase/migrations/` y probarse primero en local.

1. Copiar `supabase/migration_plantilla.sql` a `supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`.
2. Aplicar y probar el SQL en local.
3. Probar la app en http://localhost:5173.
4. Respaldar producción.
5. Aplicar el SQL en el SQL Editor de Supabase producción dentro de `BEGIN; ... COMMIT;`.
6. Verificar y luego mergear el código a `main`.
7. Registrar la migración en `supabase/migrations/APLICADAS.md`.

Detalle completo en `supabase/migrations/README.md`.

## Pasar cambios a producción

1. Probar y aprobar en local.
2. Aplicar primero los cambios de base de datos en producción, con respaldo previo.
3. Mergear el código a `main` para que Vercel lo despliegue.
4. Nunca llevar datos de prueba ni `correlativos_actas` local a producción.

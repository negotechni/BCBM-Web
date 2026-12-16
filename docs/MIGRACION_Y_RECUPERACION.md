# Procedimiento de Migración de Datos y Recuperación — BCBM Web

## 1. Aplicación de esquema en Supabase (`BCBM`)

Ejecuta en orden las 4 migraciones SQL ubicadas en `supabase/migrations/`:
1. `202612160001_bcbm_schema_base.sql` (14 tablas, índices, índice parcial `uq_unidad_salida_abierta`, 22 semillas de `TIPO_SERVICIO`)
2. `202612160002_bcbm_security_rls.sql` (helpers `America/Managua`, validación en vivo `bcbm_usuario_actual`, RLS y revocación de escrituras directas)
3. `202612160003_bcbm_rpc_operaciones.sql` (18 funciones RPC transaccionales con `FOR UPDATE` y bloqueo optimista)
4. `202612160004_bcbm_rpc_reportes.sql` (5 funciones RPC de Inicio y Reportes)

Para una instalación nueva sin datos operativos previos, puedes cargar los catálogos iniciales (sin datos demo) ejecutando `supabase/seed_catalogos_iniciales.sql`.

## 2. Migración desde PostgreSQL local de escritorio (`bomberos_db`)

Si deseas importar datos operativos reales existentes en la base local:

```bash
SOURCE_DATABASE_URL="postgresql://bcbm_app:<clave>@localhost:5432/bomberos_db" \
TARGET_DATABASE_URL="postgresql://postgres:<clave>@db.<project-ref>.supabase.co:5432/postgres" \
NEXT_PUBLIC_SUPABASE_URL="https://<project-ref>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
npx tsx scripts/migrar-desde-postgres-local.ts
```

El importador:
- Conserva todos los `id` originales y resincroniza las secuencias `SERIAL`.
- Respeta relaciones históricas incluyendo `asignacion`, `dotacion_equipo` y `operador_unidad`.
- No copia contraseñas de demostración ni hashes BCrypt inactivos: crea identidades nuevas en Supabase Auth con contraseñas temporales aleatorias que el administrador debe actualizar desde el módulo **Usuarios**.
- Nunca debe ejecutarse con scripts de demostración (`datos_prueba.sql`, `datos_demo_*.sql`) sobre producción.

## 3. Recuperación ante desastres (Backup y Restore)

- **Respaldo lógico de datos**:
  ```bash
  pg_dump --format=custom --no-owner --schema=public "$TARGET_DATABASE_URL" -f bcbm_backup_$(date +%Y%m%d).dump
  ```
- **Restauración**:
  1. Aplica primero las migraciones `202612160001`..`0004` en el proyecto destino.
  2. Restaura datos con `pg_restore --data-only --disable-triggers -d "$TARGET_DATABASE_URL" bcbm_backup_YYYYMMDD.dump`.
  3. Ejecuta el bloque de provisión de `scripts/migrar-desde-postgres-local.ts` para revincular usuarios en `auth.users` si el proyecto Supabase cambió.
- **Recuperación del primer administrador**: Si la tabla `public.usuario` está vacía, visita `/login` → **Configuración inicial → Crear primer administrador**.

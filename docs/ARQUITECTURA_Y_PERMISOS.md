# Arquitectura, Seguridad, RLS y Permisos — BCBM Systems Web

## 1. Diseño por capas

1. **Presentación (`src/app/**`, `src/components/**`)**:
   - App Router con Server Components para verificación inicial de sesión y Client Components modulares por pantalla.
   - Sin lógica de negocio crítica en el navegador: todas las escrituras se ejecutan en rutas del servidor (`/api/*`) respaldadas por funciones PostgreSQL atómicas (`rpc_*`).
2. **Dominio puro (`src/lib/domain/**`)**:
   - Tipos estrictos, etiquetas en español, manejo horario `America/Managua`, validadores y agregaciones de reportes cubiertas por pruebas unitarias.
3. **Acceso a datos y seguridad (`src/lib/supabase/**`)**:
   - `createServerSupabaseClient()` opera con el JWT real del usuario (`auth.uid()`) para que PostgreSQL aplique RLS y las validaciones internas de cada RPC.
   - `createServiceRoleClient()` existe exclusivamente en el servidor para operaciones administrativas de Supabase Auth (alta/edición de usuarios, primer administrador y resolución de inicio de sesión por `username`). Nunca se expone al navegador.
4. **PostgreSQL / Supabase (`supabase/migrations/**`)**:
   - 14 tablas relacionales con restricciones `CHECK`, índices únicos y el índice único parcial `uq_unidad_salida_abierta` (`WHERE retorno IS NULL`).
   - 18 funciones RPC operativas + 5 funciones RPC de inicio y reportes.

## 2. Transición segura de autenticación

El sistema JavaFX almacenaba hashes BCrypt en `public.usuario.password_hash`. En la versión web:
- Las credenciales viven exclusivamente en **Supabase Auth (`auth.users`)**; `public.usuario` enlaza cada perfil mediante `auth_user_id UUID UNIQUE REFERENCES auth.users(id)`.
- El acceso conserva la experiencia de cabina por nombre de usuario (`username`), mapeado en el servidor hacia el correo registrado o `<username>@bcbm.local`.
- En **cada** petición del servidor (`obtenerSesionActiva`) y en **cada** función RPC (`bcbm_usuario_actual`), se revalida en vivo que:
  1. Exista sesión válida en Supabase Auth.
  2. `public.usuario.activo = TRUE`.
  3. Si tiene `bombero_id`, el bombero **no** esté en estado `DE_BAJA`.
- Si un administrador desactiva una cuenta o da de baja a un bombero, su acceso queda revocado de inmediato en todas las rutas y RPCs, incluso antes de que expire el JWT.

## 3. Matriz de permisos (RBAC) y RLS

RLS está habilitado en las 14 tablas. Se revocó `INSERT`, `UPDATE`, `DELETE` y `TRUNCATE` directo para `anon` y `authenticated` en todas las tablas; ninguna escritura puede saltarse las RPCs ni autoasignar roles.

| Módulo / Operación | `ADMIN` | `DESPACHADOR` | `BOMBERO` |
|---|---|---|---|
| Inicio (KPIs, gráficos, clima, listas) | Institucional completo | Institucional completo | Solo ficha personal |
| Emergencias y actas (CRUD, cierre, tipos) | Completo | Completo | Bloqueado (UI + API + RLS + RPC) |
| Despacho y movimientos | Completo | Completo | Bloqueado (UI + API + RLS + RPC) |
| Otros servicios | Completo | Completo | Bloqueado (UI + API + RLS + RPC) |
| Reportes (Cabina, Emergencias, Equipos, Personal + PDF/Excel/CSV) | Completo | Completo | Bloqueado (UI + API + RPC) |
| Unidades y dotación parcial | Consulta + CRUD + dotación | Solo lectura | Solo lectura |
| Personal | Consulta total + CRUD + baja/reactivar | Solo lectura total | Solo lectura de su propia ficha (`RLS`) |
| Equipos | Consulta + CRUD | Solo lectura | Solo lectura |
| Mantenimiento | Consulta + registro | Solo lectura | Solo lectura |
| Usuarios y acceso | Completo | Bloqueado | Bloqueado |
| Configuración general (Catálogos, Operadores, Tipos, Unidades) | Completo | Bloqueado | Bloqueado |

## 4. Control de concurrencia y orden libre de interbloqueos

Todas las operaciones críticas usan transacciones de PostgreSQL con `SELECT ... FOR UPDATE` en orden determinístico idéntico al sistema Java:
- **Despacho / Otros servicios (`_bcbm_crear_salida`)**: `unidad` → `emergencia` (si aplica) → `bombero` en orden ascendente de `id`, reforzado por el índice único parcial `uq_unidad_salida_abierta`.
- **Llegada / Retorno (`rpc_marcar_llegada`, `rpc_registrar_retorno`)**: `unidad` → `salida_unidad` → participantes `bombero` en orden ascendente de `id`.
- **Usuarios / Baja de personal (`rpc_guardar_usuario_perfil`, `rpc_cambiar_baja_bombero`)**: `usuario ORDER BY id` → `bombero`.
- **Dotación parcial (`rpc_mover_equipo`)**: `equipo` → `unidad`.
- **Bloqueo optimista (`version`)**: `emergencia`, `tipo_emergencia` y `opcion_catalogo` verifican `version` en cada actualización/eliminación/cierre.

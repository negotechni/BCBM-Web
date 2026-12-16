# BCBM Systems Web — Benemérito Cuerpo de Bomberos de Managua

Sistema web profesional migrado desde la aplicación de escritorio JavaFX **BCBM_Systems** (`https://github.com/CatilloZzz/BCBM_Systems.git`), conservando el 100% de sus funcionalidades operativas, reglas de negocio, control de concurrencia, seguridad por rol y reportes PDF/Excel.

## Arquitectura tecnológica

- **Frontend y Backend**: Next.js 15 (App Router) + React 19 + TypeScript (modo estricto) + Tailwind CSS v4.
- **Base de datos y autenticación**: Supabase (PostgreSQL 17 + Supabase Auth + RLS + funciones RPC transaccionales `SECURITY DEFINER` con bloqueos `FOR UPDATE` y bloqueo optimista `version`).
- **Gráficos y visualizaciones**: Recharts + diseño institucional BCBM con el escudo oficial.
- **Exportaciones**:
  - **PDF**: `jspdf` + `jspdf-autotable` (A4 horizontal con cabeceras institucionales BCBM, paginación y vista previa embebida en navegador + impresión).
  - **Excel (.xlsx)**: `exceljs` con todas las hojas, formatos numéricos (`#,##0`, `0.0%`), fechas nativas, encabezados congelados y autofiltros del sistema original.
  - **CSV**: UTF-8 con BOM y protección contra inyección de fórmulas (`= + - @`) para Reportes de Cabina.
- **Integraciones externas**:
  - Open-Meteo (clima en Managua bajo demanda en Inicio).
  - OpenStreetMap Nominatim (buscador de referencias públicas en Managua con caché y control de tasa de 1.1 s).
- **Zona horaria**: `America/Managua` (UTC-6) en base de datos, validaciones y visualización.

## Requisitos previos

- Node.js 20+ (probado con Node 24)
- Proyecto Supabase (`BCBM`) con las migraciones en `supabase/migrations/` aplicadas
- Cuenta Vercel para despliegue

## Instalación y desarrollo local

1. Instala dependencias:
   ```bash
   npm install
   ```
2. Copia la plantilla de variables de entorno:
   ```bash
   cp .env.example .env.local
   ```
3. Completa `.env.local` con las credenciales de tu proyecto Supabase `BCBM`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (solo servidor, **nunca** exponer al navegador)
   - `NEXT_PUBLIC_APP_URL`
4. Aplica las migraciones en Supabase (`supabase/migrations/202612160001..0004`) y opcionalmente los catálogos iniciales (`supabase/seed_catalogos_iniciales.sql`).
5. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
6. Abre `http://localhost:3000/login`. Si todavía no existen usuarios, despliega **Configuración inicial → Crear primer administrador**.

## Comandos de verificación

```bash
npm run typecheck   # Comprobación estricta de TypeScript
npm run lint        # ESLint Next.js
npm run test        # Pruebas unitarias (validaciones, reportes, PDF, Excel, CSV)
npm run build       # Compilación de producción Next.js
```

Para ejecutar la suite de integración y concurrencia en vivo contra Supabase:

```bash
RUN_SUPABASE_INTEGRATION=1 npx vitest run tests/integration/supabase-e2e-concurrency.test.ts
```

## Despliegue en Vercel

1. Conecta el repositorio privado `BCBM-Web` en Vercel.
2. Configura las variables de entorno en **Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (tipo **Secret**)
   - `NEXT_PUBLIC_APP_URL` (URL pública desplegada en Vercel)
   - `BCBM_AUTH_EMAIL_DOMAIN=bcbm.local`
3. En Supabase (**Authentication → URL Configuration**), agrega la URL de Vercel en *Site URL* y *Redirect URLs*.
4. Framework Preset: **Next.js**, Root Directory: `.`, Build Command: `npm run build`.

## Documentación adicional

- [Arquitectura y permisos](docs/ARQUITECTURA_Y_PERMISOS.md)
- [Matriz de funcionalidades migradas](docs/MATRIZ_FUNCIONALIDADES.md)
- [Procedimiento de migración y recuperación](docs/MIGRACION_Y_RECUPERACION.md)

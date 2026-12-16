-- ==============================================================================
-- BCBM Systems Web — Migración 007: Privilegios explícitos para service_role
-- Garantiza que el backend (API Routes / Auth Admin) con service_role pueda
-- operar sobre las tablas y secuencias sin depender de default privileges.
-- ==============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

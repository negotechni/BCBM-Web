-- ==============================================================================
-- BCBM Systems Web — Migración 006: Endurecimiento según Supabase Security Advisors
-- Fija search_path inmutable en funciones auxiliares de hora y restringe
-- rpc_requiere_primer_admin exclusivamente a service_role.
-- ==============================================================================

ALTER FUNCTION public.bcbm_now_managua() SET search_path = public;
ALTER FUNCTION public.bcbm_today_managua() SET search_path = public;
REVOKE ALL ON FUNCTION public.rpc_requiere_primer_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rpc_requiere_primer_admin() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_requiere_primer_admin() TO service_role;

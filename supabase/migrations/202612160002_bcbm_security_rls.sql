-- ==============================================================================
-- BCBM Systems Web — Migración 002: Helpers de zona horaria (America/Managua),
-- funciones de sesión/permisos, RLS estricto y revocación de escrituras directas.
-- ==============================================================================

-- Zona horaria institucional: America/Managua (UTC-6 sin horario de verano)
CREATE OR REPLACE FUNCTION public.bcbm_now_managua()
RETURNS TIMESTAMP
LANGUAGE sql
STABLE
AS $$
    SELECT (now() AT TIME ZONE 'America/Managua')::timestamp;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_today_managua()
RETURNS DATE
LANGUAGE sql
STABLE
AS $$
    SELECT (now() AT TIME ZONE 'America/Managua')::date;
$$;

-- Valida sesión en vivo contra usuario.activo y bombero.estado <> 'DE_BAJA'
CREATE OR REPLACE FUNCTION public.bcbm_usuario_actual()
RETURNS public.usuario
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_user public.usuario;
    v_bombero_estado VARCHAR(20);
BEGIN
    IF v_uid IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT * INTO v_user
    FROM public.usuario
    WHERE auth_user_id = v_uid
    LIMIT 1;

    IF NOT FOUND OR NOT v_user.activo THEN
        RETURN NULL;
    END IF;

    IF v_user.bombero_id IS NOT NULL THEN
        SELECT estado INTO v_bombero_estado
        FROM public.bombero
        WHERE id = v_user.bombero_id;

        IF v_bombero_estado = 'DE_BAJA' THEN
            RETURN NULL;
        END IF;
    END IF;

    RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_exigir_usuario()
RETURNS public.usuario
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user public.usuario;
BEGIN
    v_user := public.bcbm_usuario_actual();
    IF v_user.id IS NULL THEN
        RAISE EXCEPTION 'La sesión ya no tiene acceso. Inicia sesión nuevamente.'
            USING ERRCODE = '42501';
    END IF;
    RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_exigir_admin()
RETURNS public.usuario
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user public.usuario;
BEGIN
    v_user := public.bcbm_exigir_usuario();
    IF v_user.rol <> 'ADMIN' THEN
        RAISE EXCEPTION 'Esta operación requiere el rol ADMIN.'
            USING ERRCODE = '42501';
    END IF;
    RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_exigir_cabina()
RETURNS public.usuario
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user public.usuario;
BEGIN
    v_user := public.bcbm_exigir_usuario();
    IF v_user.rol NOT IN ('ADMIN', 'DESPACHADOR') THEN
        RAISE EXCEPTION 'Se requiere acceso de administración o despacho.'
            USING ERRCODE = '42501';
    END IF;
    RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_rol_actual()
RETURNS VARCHAR(20)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (public.bcbm_usuario_actual()).rol;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_bombero_id_actual()
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (public.bcbm_usuario_actual()).bombero_id;
$$;

-- Función pública mínima para consultar si el sistema requiere configurar el primer admin
CREATE OR REPLACE FUNCTION public.rpc_requiere_primer_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT NOT EXISTS (SELECT 1 FROM public.usuario LIMIT 1);
$$;

REVOKE ALL ON FUNCTION public.bcbm_usuario_actual() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bcbm_exigir_usuario() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bcbm_exigir_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bcbm_exigir_cabina() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bcbm_rol_actual() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bcbm_bombero_id_actual() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.bcbm_now_managua() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bcbm_today_managua() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bcbm_usuario_actual() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bcbm_rol_actual() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bcbm_bombero_id_actual() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_requiere_primer_admin() TO anon, authenticated, service_role;

-- ==============================================================================
-- Habilitar RLS y revocar escrituras directas desde navegador (anon/authenticated)
-- Todas las escrituras pasan exclusivamente por RPCs transaccionales con locks.
-- ==============================================================================

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'bombero', 'usuario', 'tipo_emergencia', 'emergencia', 'unidad',
        'asignacion', 'equipo', 'dotacion_equipo', 'mantenimiento_equipo',
        'otro_servicio', 'salida_unidad', 'salida_participante',
        'opcion_catalogo', 'operador_unidad'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', t);
    END LOOP;
END $$;

-- Políticas SELECT mínimas por rol (idempotentes con DROP POLICY IF EXISTS)

-- bombero: ADMIN y DESPACHADOR ven todo; BOMBERO solo su ficha propia
DROP POLICY IF EXISTS bombero_select_policy ON public.bombero;
CREATE POLICY bombero_select_policy ON public.bombero
    FOR SELECT TO authenticated
    USING (
        public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR')
        OR (public.bcbm_rol_actual() = 'BOMBERO' AND id = public.bcbm_bombero_id_actual())
    );

-- usuario: ADMIN ve todos; cualquier usuario activo ve solo su propio perfil
DROP POLICY IF EXISTS usuario_select_policy ON public.usuario;
CREATE POLICY usuario_select_policy ON public.usuario
    FOR SELECT TO authenticated
    USING (
        public.bcbm_rol_actual() = 'ADMIN'
        OR (public.bcbm_rol_actual() IS NOT NULL AND auth_user_id = auth.uid())
    );

-- tipo_emergencia: cualquier usuario autenticado activo
DROP POLICY IF EXISTS tipo_emergencia_select_policy ON public.tipo_emergencia;
CREATE POLICY tipo_emergencia_select_policy ON public.tipo_emergencia
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

-- emergencia: solo ADMIN y DESPACHADOR
DROP POLICY IF EXISTS emergencia_select_policy ON public.emergencia;
CREATE POLICY emergencia_select_policy ON public.emergencia
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

-- unidad, equipo, dotacion_equipo, mantenimiento_equipo: cualquier usuario activo
DROP POLICY IF EXISTS unidad_select_policy ON public.unidad;
CREATE POLICY unidad_select_policy ON public.unidad
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

DROP POLICY IF EXISTS equipo_select_policy ON public.equipo;
CREATE POLICY equipo_select_policy ON public.equipo
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

DROP POLICY IF EXISTS dotacion_equipo_select_policy ON public.dotacion_equipo;
CREATE POLICY dotacion_equipo_select_policy ON public.dotacion_equipo
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

DROP POLICY IF EXISTS mantenimiento_equipo_select_policy ON public.mantenimiento_equipo;
CREATE POLICY mantenimiento_equipo_select_policy ON public.mantenimiento_equipo
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

-- asignacion, otro_servicio, salida_unidad, salida_participante, operador_unidad: solo cabina
DROP POLICY IF EXISTS asignacion_select_policy ON public.asignacion;
CREATE POLICY asignacion_select_policy ON public.asignacion
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS otro_servicio_select_policy ON public.otro_servicio;
CREATE POLICY otro_servicio_select_policy ON public.otro_servicio
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS salida_unidad_select_policy ON public.salida_unidad;
CREATE POLICY salida_unidad_select_policy ON public.salida_unidad
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS salida_participante_select_policy ON public.salida_participante;
CREATE POLICY salida_participante_select_policy ON public.salida_participante
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS operador_unidad_select_policy ON public.operador_unidad;
CREATE POLICY operador_unidad_select_policy ON public.operador_unidad
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

-- opcion_catalogo: ADMIN ve activas e inactivas; otros usuarios activos ven solo activas
DROP POLICY IF EXISTS opcion_catalogo_select_policy ON public.opcion_catalogo;
CREATE POLICY opcion_catalogo_select_policy ON public.opcion_catalogo
    FOR SELECT TO authenticated
    USING (
        public.bcbm_rol_actual() = 'ADMIN'
        OR (public.bcbm_rol_actual() IS NOT NULL AND activo = TRUE)
    );

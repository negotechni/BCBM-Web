-- ==============================================================================
-- BCBM Systems Web — Script consolidado idempotente para Supabase SQL Editor
-- ==============================================================================

-- >>> INICIO: supabase/migrations/202612160001_bcbm_schema_base.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 001: Esquema base completo (equivalente a
-- schema.sql + migraciones 001..009 del sistema de escritorio + enlace a
-- Supabase Auth).
-- Idempotente y no destructiva: protege datos existentes en el proyecto BCBM.
-- ==============================================================================

-- 1. PERSONAL (bombero)
CREATE TABLE IF NOT EXISTS public.bombero (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    rango VARCHAR(40) NOT NULL,
    telefono VARCHAR(20),
    fecha_ingreso DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::date),
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'EN_EMERGENCIA', 'EN_SERVICIO', 'DE_BAJA')),
    compania VARCHAR(80),
    escuadra VARCHAR(1) CHECK (escuadra IS NULL OR escuadra IN ('A', 'B')),
    operador_todas BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT ck_bombero_escuadra_compania CHECK (escuadra IS NULL OR compania IS NOT NULL)
);

-- 2. USUARIOS (usuario + enlace Supabase Auth)
CREATE TABLE IF NOT EXISTS public.usuario (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(100),
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('ADMIN', 'DESPACHADOR', 'BOMBERO')),
    bombero_id INT UNIQUE REFERENCES public.bombero(id),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    email VARCHAR(120) UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_usuario_bombero_rol CHECK (rol <> 'BOMBERO' OR bombero_id IS NOT NULL)
);

ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS auth_user_id UUID;
ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS email VARCHAR(120);
ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.usuario ALTER COLUMN password_hash DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_auth_user_id
    ON public.usuario(auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_email_lower
    ON public.usuario(lower(email)) WHERE email IS NOT NULL;

-- 3. TIPOS DE EMERGENCIA (tipo_emergencia)
CREATE TABLE IF NOT EXISTS public.tipo_emergencia (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    nombre VARCHAR(60) NOT NULL UNIQUE CHECK (length(btrim(nombre)) > 0)
);

-- 4. EMERGENCIAS Y ACTAS (emergencia)
CREATE TABLE IF NOT EXISTS public.emergencia (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    tipo_id INT REFERENCES public.tipo_emergencia(id),
    direccion VARCHAR(200),
    descripcion TEXT,
    prioridad VARCHAR(10) CHECK (prioridad IS NULL OR prioridad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    estado VARCHAR(20) NOT NULL DEFAULT 'REPORTADA'
        CHECK (estado IN ('REPORTADA', 'EN_CURSO', 'CERRADA')),
    fecha_hora TIMESTAMP NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::timestamp),
    fecha_cierre TIMESTAMP,
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    numero_acta VARCHAR(30),
    escuadra VARCHAR(100),
    solicitante VARCHAR(120),
    telefono VARCHAR(30),
    descripcion_final TEXT,
    resultado VARCHAR(24) CHECK (resultado IS NULL OR resultado IN ('ATENDIDA', 'FALSA_ALARMA', 'NO_ATENDIDA')),
    latitud DOUBLE PRECISION,
    longitud DOUBLE PRECISION,
    CONSTRAINT ck_emergencia_fecha_cierre CHECK (fecha_cierre IS NULL OR fecha_cierre >= fecha_hora),
    CONSTRAINT ck_emergencia_cerrada_fecha CHECK (estado <> 'CERRADA' OR fecha_cierre IS NOT NULL),
    CONSTRAINT ck_emergencia_coordenadas CHECK (
        (latitud IS NULL AND longitud IS NULL) OR
        (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS emergencia_numero_acta_idx
    ON public.emergencia (lower(numero_acta));
CREATE INDEX IF NOT EXISTS idx_emergencia_estado ON public.emergencia(estado);
CREATE INDEX IF NOT EXISTS idx_emergencia_fecha ON public.emergencia(fecha_hora);

-- 5. UNIDADES / FLOTA (unidad)
CREATE TABLE IF NOT EXISTS public.unidad (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    tipo VARCHAR(30) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'EN_EMERGENCIA', 'EN_SERVICIO', 'MANTENIMIENTO'))
);

-- 6. ASIGNACIONES LEGADAS (asignacion — solo lectura histórica / bloqueo de cierre)
CREATE TABLE IF NOT EXISTS public.asignacion (
    id SERIAL PRIMARY KEY,
    emergencia_id INT NOT NULL REFERENCES public.emergencia(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    bombero_id INT NOT NULL REFERENCES public.bombero(id),
    fecha_asignacion TIMESTAMP NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Managua')::timestamp),
    UNIQUE (emergencia_id, bombero_id)
);

CREATE INDEX IF NOT EXISTS idx_asignacion_emergencia ON public.asignacion(emergencia_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_bombero ON public.asignacion(bombero_id);

-- 7. INVENTARIO DE EQUIPOS (equipo)
CREATE TABLE IF NOT EXISTS public.equipo (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    categoria VARCHAR(40) NOT NULL,
    cantidad INT NOT NULL DEFAULT 1 CHECK (cantidad >= 0),
    estado VARCHAR(20) NOT NULL DEFAULT 'OPERATIVO'
        CHECK (estado IN ('OPERATIVO', 'EN_REPARACION', 'BAJA')),
    ultimo_mantenimiento DATE,
    unidad_id INT REFERENCES public.unidad(id)
);

-- 8. DOTACIÓN PARCIAL POR UNIDAD (dotacion_equipo)
CREATE TABLE IF NOT EXISTS public.dotacion_equipo (
    id SERIAL PRIMARY KEY,
    equipo_id INT NOT NULL REFERENCES public.equipo(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    CONSTRAINT uq_dotacion_equipo_unidad UNIQUE (equipo_id, unidad_id)
);

CREATE INDEX IF NOT EXISTS idx_dotacion_equipo_unidad ON public.dotacion_equipo(unidad_id);

-- 9. HISTORIAL DE MANTENIMIENTO (mantenimiento_equipo)
CREATE TABLE IF NOT EXISTS public.mantenimiento_equipo (
    id SERIAL PRIMARY KEY,
    equipo_id INT NOT NULL REFERENCES public.equipo(id),
    fecha DATE NOT NULL,
    descripcion TEXT NOT NULL CHECK (length(btrim(descripcion)) > 0),
    proxima_fecha DATE,
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    CONSTRAINT ck_mantenimiento_proxima CHECK (proxima_fecha IS NULL OR proxima_fecha >= fecha)
);

CREATE INDEX IF NOT EXISTS idx_mantenimiento_equipo_fecha
    ON public.mantenimiento_equipo(equipo_id, fecha DESC);

-- 10. OTROS SERVICIOS (otro_servicio)
CREATE TABLE IF NOT EXISTS public.otro_servicio (
    id SERIAL PRIMARY KEY,
    escuadra_departamento VARCHAR(100) NOT NULL CHECK (length(btrim(escuadra_departamento)) > 0),
    tipo VARCHAR(100) NOT NULL CHECK (length(btrim(tipo)) > 0),
    detalle TEXT NOT NULL CHECK (length(btrim(detalle)) BETWEEN 1 AND 4000)
);

-- 11. SALIDAS / DESPACHO DE UNIDADES (salida_unidad)
CREATE TABLE IF NOT EXISTS public.salida_unidad (
    id SERIAL PRIMARY KEY,
    emergencia_id INT REFERENCES public.emergencia(id),
    otro_servicio_id INT REFERENCES public.otro_servicio(id),
    unidad_id INT NOT NULL REFERENCES public.unidad(id),
    operador_id INT NOT NULL REFERENCES public.bombero(id),
    jefe_id INT REFERENCES public.bombero(id),
    registrado_por INT NOT NULL REFERENCES public.usuario(id),
    salida TIMESTAMP NOT NULL,
    llegada TIMESTAMP,
    retorno TIMESTAMP,
    CONSTRAINT ck_salida_destino CHECK ((emergencia_id IS NOT NULL) <> (otro_servicio_id IS NOT NULL)),
    CONSTRAINT ck_salida_llegada CHECK (llegada IS NULL OR (emergencia_id IS NOT NULL AND llegada >= salida)),
    CONSTRAINT ck_salida_retorno CHECK (
        retorno IS NULL OR (retorno >= salida AND (llegada IS NULL OR retorno >= llegada))
    ),
    CONSTRAINT ck_salida_secuencia CHECK (
        emergencia_id IS NULL OR retorno IS NULL OR llegada IS NOT NULL
    )
);

-- Índice único parcial que impide salidas simultáneas abiertas de una misma unidad
CREATE UNIQUE INDEX IF NOT EXISTS uq_unidad_salida_abierta
    ON public.salida_unidad(unidad_id) WHERE retorno IS NULL;
CREATE INDEX IF NOT EXISTS idx_salida_emergencia ON public.salida_unidad(emergencia_id);
CREATE INDEX IF NOT EXISTS idx_salida_servicio ON public.salida_unidad(otro_servicio_id);
CREATE INDEX IF NOT EXISTS idx_salida_mes ON public.salida_unidad(salida);

-- 12. PARTICIPANTES POR SALIDA (salida_participante)
CREATE TABLE IF NOT EXISTS public.salida_participante (
    salida_id INT NOT NULL REFERENCES public.salida_unidad(id) ON DELETE CASCADE,
    bombero_id INT NOT NULL REFERENCES public.bombero(id),
    PRIMARY KEY (salida_id, bombero_id)
);

CREATE INDEX IF NOT EXISTS idx_participante_bombero ON public.salida_participante(bombero_id);

-- 13. CATÁLOGOS CONFIGURABLES (opcion_catalogo)
CREATE TABLE IF NOT EXISTS public.opcion_catalogo (
    id SERIAL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    grupo VARCHAR(30) NOT NULL CHECK (
        grupo IN ('RANGO', 'COMPANIA', 'CATEGORIA_EQUIPO', 'TIPO_UNIDAD', 'DEPARTAMENTO', 'TIPO_SERVICIO')
    ),
    nombre VARCHAR(100) NOT NULL CHECK (length(btrim(nombre)) > 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalogo_nombre
    ON public.opcion_catalogo(grupo, lower(nombre));

-- 14. AUTORIZACIONES DE OPERADORES POR UNIDAD (operador_unidad)
CREATE TABLE IF NOT EXISTS public.operador_unidad (
    bombero_id INT NOT NULL REFERENCES public.bombero(id) ON DELETE CASCADE,
    unidad_id INT NOT NULL REFERENCES public.unidad(id) ON DELETE CASCADE,
    PRIMARY KEY (bombero_id, unidad_id)
);

-- ==============================================================================
-- Semillas operativas idempotentes del catálogo TIPO_SERVICIO (idénticas a
-- schema.sql y migración 009_catalogos_servicios.sql).
-- ==============================================================================
INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
SELECT 'TIPO_SERVICIO', v.nombre, TRUE
FROM (VALUES
    ('COBERTURA_EVENTOS'),
    ('GESTION_ADMINISTRATIVA'),
    ('TALLER'),
    ('CAPACITACION'),
    ('GESTION_DPC'),
    ('CAPACITACION_PERSONAL'),
    ('REUNION_OPERATIVA'),
    ('GESTIONES_VARIAS'),
    ('LABOR_PREVENTIVA'),
    ('INFORME'),
    ('PROTECCION_SERVICIOS'),
    ('SERVICIO_ESPECIAL'),
    ('SERVICIO_FUNEBRE'),
    ('SERVICIO_OPERATIVO'),
    ('SIMULACRO'),
    ('SUMINISTRO_COMBUSTIBLE'),
    ('SUMINISTRO_AGUA'),
    ('TRASLADO_BOMBEROS'),
    ('TRASLADO_PACIENTES'),
    ('VIAJE_AGUA'),
    ('RECORRIDO'),
    ('OTRO')
) AS v(nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.opcion_catalogo o
    WHERE o.grupo = 'TIPO_SERVICIO' AND lower(btrim(o.nombre)) = lower(v.nombre)
);

-- <<< FIN: supabase/migrations/202612160001_bcbm_schema_base.sql

-- >>> INICIO: supabase/migrations/202612160002_bcbm_security_rls.sql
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

-- <<< FIN: supabase/migrations/202612160002_bcbm_security_rls.sql

-- >>> INICIO: supabase/migrations/202612160003_bcbm_rpc_operaciones.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 003: Funciones RPC transaccionales con bloqueos
-- pesimistas (FOR UPDATE), bloqueo optimista (version) y validación de reglas.
-- ==============================================================================

-- Helper interno: validar opción activa de catálogo (permite conservar valor anterior)
CREATE OR REPLACE FUNCTION public._bcbm_validar_catalogo(
    p_grupo TEXT,
    p_valor TEXT,
    p_anterior TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_valor IS NOT DISTINCT FROM p_anterior THEN
        RETURN;
    END IF;
    IF p_valor IS NULL OR btrim(p_valor) = '' THEN
        RAISE EXCEPTION 'Selecciona una opción válida para %.', p_grupo
            USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.opcion_catalogo
        WHERE grupo = p_grupo AND nombre = p_valor AND activo = TRUE
    ) THEN
        RAISE EXCEPTION 'La opción "%" no está activa en el catálogo %.', p_valor, p_grupo
            USING ERRCODE = '22023';
    END IF;
END;
$$;

-- Helper interno: crear salida atómicamente (compartido por Emergencias y Otros servicios)
CREATE OR REPLACE FUNCTION public._bcbm_crear_salida(
    p_actor_id INT,
    p_emergencia_id INT,
    p_servicio_id INT,
    p_unidad_id INT,
    p_operador_id INT,
    p_jefe_id INT,
    p_participantes INT[],
    p_salida TIMESTAMP
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_unidad public.unidad;
    v_emergencia public.emergencia;
    v_now TIMESTAMP := public.bcbm_now_managua();
    v_estado_destino VARCHAR(20);
    v_tripulacion INT[];
    v_bid INT;
    v_bombero public.bombero;
    v_salida_id INT;
BEGIN
    IF (p_emergencia_id IS NULL) = (p_servicio_id IS NULL) THEN
        RAISE EXCEPTION 'Cada salida debe corresponder exclusivamente a una emergencia o a otro servicio.'
            USING ERRCODE = '22023';
    END IF;
    IF p_unidad_id IS NULL OR p_unidad_id <= 0 THEN
        RAISE EXCEPTION 'Seleccione una unidad válida.' USING ERRCODE = '22023';
    END IF;
    IF p_operador_id IS NULL OR p_operador_id <= 0 THEN
        RAISE EXCEPTION 'Seleccione un operador válido.' USING ERRCODE = '22023';
    END IF;
    IF p_salida IS NULL THEN
        RAISE EXCEPTION 'Seleccione la fecha y hora de salida.' USING ERRCODE = '22023';
    END IF;
    IF p_salida > v_now + INTERVAL '2 seconds' THEN
        RAISE EXCEPTION 'La fecha y hora de salida no puede ser futura.' USING ERRCODE = '22023';
    END IF;

    -- 1. Bloquear unidad (orden libre de interbloqueo: unidad -> emergencia -> bomberos ASC)
    SELECT * INTO v_unidad FROM public.unidad WHERE id = p_unidad_id FOR UPDATE;
    IF NOT FOUND OR v_unidad.estado <> 'DISPONIBLE' THEN
        RAISE EXCEPTION 'La unidad está ocupada, en mantenimiento o ya no existe. Actualice la lista.'
            USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.salida_unidad WHERE unidad_id = p_unidad_id AND retorno IS NULL) THEN
        RAISE EXCEPTION 'La unidad ya tiene una salida abierta.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.salida_unidad WHERE unidad_id = p_unidad_id AND retorno > p_salida) THEN
        RAISE EXCEPTION 'La salida es anterior al último retorno de esa unidad. Revise la fecha y hora.'
            USING ERRCODE = '22023';
    END IF;

    -- 2. Si es emergencia, bloquear emergencia y validar que esté abierta
    IF p_emergencia_id IS NOT NULL THEN
        SELECT * INTO v_emergencia FROM public.emergencia WHERE id = p_emergencia_id FOR UPDATE;
        IF NOT FOUND OR v_emergencia.estado = 'CERRADA' THEN
            RAISE EXCEPTION 'Seleccione una emergencia abierta.' USING ERRCODE = '22023';
        END IF;
        v_estado_destino := 'EN_EMERGENCIA';
    ELSE
        v_estado_destino := 'EN_SERVICIO';
    END IF;

    -- 3. Construir lista ordenada y única de participantes (incluyendo operador y jefe una sola vez)
    SELECT ARRAY(
        SELECT DISTINCT x
        FROM unnest(
            COALESCE(p_participantes, ARRAY[]::INT[])
            || ARRAY[p_operador_id]
            || CASE WHEN p_jefe_id IS NOT NULL THEN ARRAY[p_jefe_id] ELSE ARRAY[]::INT[] END
        ) AS x
        WHERE x IS NOT NULL
        ORDER BY x
    ) INTO v_tripulacion;

    -- 4. Bloquear cada bombero en orden ascendente de ID, verificar disponibilidad y último retorno
    FOREACH v_bid IN ARRAY v_tripulacion
    LOOP
        IF v_bid <= 0 THEN
            RAISE EXCEPTION 'Seleccione integrantes válidos para la tripulación.' USING ERRCODE = '22023';
        END IF;
        SELECT * INTO v_bombero FROM public.bombero WHERE id = v_bid FOR UPDATE;
        IF NOT FOUND OR v_bombero.estado <> 'DISPONIBLE' THEN
            RAISE EXCEPTION 'Un integrante ya no está disponible. Actualice la tripulación.'
                USING ERRCODE = '22023';
        END IF;
        IF EXISTS (
            SELECT 1
            FROM public.salida_unidad s
            JOIN public.salida_participante sp ON sp.salida_id = s.id
            WHERE sp.bombero_id = v_bid AND s.retorno > p_salida
        ) THEN
            RAISE EXCEPTION 'La salida es anterior al último retorno de un integrante.'
                USING ERRCODE = '22023';
        END IF;

        -- Verificar autorización del operador para esta unidad
        IF v_bid = p_operador_id THEN
            IF NOT v_bombero.operador_todas AND NOT EXISTS (
                SELECT 1 FROM public.operador_unidad
                WHERE bombero_id = p_operador_id AND unidad_id = p_unidad_id
            ) THEN
                RAISE EXCEPTION 'La persona seleccionada no está autorizada para operar la unidad %.', v_unidad.codigo
                    USING ERRCODE = '22023';
            END IF;
        END IF;
    END LOOP;

    -- 5. Actualizar estados de personal, unidad y emergencia, e insertar salida + tripulación
    UPDATE public.bombero SET estado = v_estado_destino WHERE id = ANY(v_tripulacion);
    UPDATE public.unidad SET estado = v_estado_destino WHERE id = p_unidad_id;

    INSERT INTO public.salida_unidad (
        emergencia_id, otro_servicio_id, unidad_id, operador_id, jefe_id, registrado_por, salida
    )
    VALUES (
        p_emergencia_id, p_servicio_id, p_unidad_id, p_operador_id, p_jefe_id, p_actor_id, p_salida
    )
    RETURNING id INTO v_salida_id;

    INSERT INTO public.salida_participante (salida_id, bombero_id)
    SELECT v_salida_id, unnest(v_tripulacion);

    IF p_emergencia_id IS NOT NULL AND v_emergencia.estado = 'REPORTADA' THEN
        UPDATE public.emergencia
        SET estado = 'EN_CURSO', version = version + 1
        WHERE id = p_emergencia_id;
    END IF;

    RETURN v_salida_id;
END;
$$;

-- ==============================================================================
-- 1. PERSONAL (Bomberos)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_bombero(
    p_id INT,
    p_nombre TEXT,
    p_apellido TEXT,
    p_cedula TEXT,
    p_rango TEXT,
    p_telefono TEXT,
    p_fecha_ingreso DATE,
    p_compania TEXT,
    p_escuadra TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_nombre TEXT := btrim(COALESCE(p_nombre, ''));
    v_apellido TEXT := btrim(COALESCE(p_apellido, ''));
    v_cedula TEXT := btrim(COALESCE(p_cedula, ''));
    v_rango TEXT := btrim(COALESCE(p_rango, ''));
    v_telefono TEXT := NULLIF(btrim(COALESCE(p_telefono, '')), '');
    v_compania TEXT := NULLIF(btrim(COALESCE(p_compania, '')), '');
    v_escuadra TEXT := NULLIF(btrim(COALESCE(p_escuadra, '')), '');
    v_actual public.bombero;
    v_res_id INT;
BEGIN
    IF v_nombre = '' OR length(v_nombre) > 100 THEN
        RAISE EXCEPTION 'El nombre es obligatorio y debe tener máximo 100 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_apellido = '' OR length(v_apellido) > 100 THEN
        RAISE EXCEPTION 'El apellido es obligatorio y debe tener máximo 100 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_cedula = '' OR length(v_cedula) > 20 THEN
        RAISE EXCEPTION 'La cédula es obligatoria y debe tener máximo 20 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_rango = '' OR length(v_rango) > 40 THEN
        RAISE EXCEPTION 'El rango es obligatorio y debe tener máximo 40 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_telefono IS NOT NULL AND length(v_telefono) > 20 THEN
        RAISE EXCEPTION 'El teléfono debe tener máximo 20 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_compania IS NOT NULL AND length(v_compania) > 80 THEN
        RAISE EXCEPTION 'La compañía debe tener máximo 80 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF p_fecha_ingreso IS NULL OR p_fecha_ingreso > public.bcbm_today_managua() THEN
        RAISE EXCEPTION 'La fecha de ingreso es obligatoria y no puede ser futura.' USING ERRCODE = '22023';
    END IF;
    IF v_escuadra IS NOT NULL THEN
        IF v_escuadra NOT IN ('A', 'B') THEN
            RAISE EXCEPTION 'La escuadra debe ser A o B.' USING ERRCODE = '22023';
        END IF;
        IF v_compania IS NULL THEN
            RAISE EXCEPTION 'Indica la compañía de esta escuadra.' USING ERRCODE = '22023';
        END IF;
    END IF;

    IF p_id IS NOT NULL THEN
        SELECT * INTO v_actual FROM public.bombero WHERE id = p_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'El registro ya no existe. Actualiza el listado.' USING ERRCODE = '22023';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM public.bombero WHERE cedula = v_cedula AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe un bombero registrado con esa cédula.' USING ERRCODE = '23505';
    END IF;

    PERFORM public._bcbm_validar_catalogo('RANGO', v_rango, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.rango END);
    IF v_compania IS NOT NULL THEN
        PERFORM public._bcbm_validar_catalogo('COMPANIA', v_compania, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.compania END);
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.bombero (nombre, apellido, cedula, rango, telefono, fecha_ingreso, compania, escuadra)
        VALUES (v_nombre, v_apellido, v_cedula, v_rango, v_telefono, p_fecha_ingreso, v_compania, v_escuadra)
        RETURNING id INTO v_res_id;
    ELSE
        UPDATE public.bombero
        SET nombre = v_nombre,
            apellido = v_apellido,
            cedula = v_cedula,
            rango = v_rango,
            telefono = v_telefono,
            fecha_ingreso = p_fecha_ingreso,
            compania = v_compania,
            escuadra = v_escuadra
        WHERE id = p_id
        RETURNING id INTO v_res_id;
    END IF;

    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cambiar_baja_bombero(
    p_id INT,
    p_baja BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario;
    v_bombero public.bombero;
BEGIN
    -- Orden de bloqueo consistente con rpc_guardar_usuario_perfil: usuario ORDER BY id -> bombero
    PERFORM 1 FROM public.usuario ORDER BY id FOR UPDATE;
    v_actor := public.bcbm_exigir_admin();

    SELECT * INTO v_bombero FROM public.bombero WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El registro ya no existe. Actualiza el listado.' USING ERRCODE = '22023';
    END IF;

    IF v_bombero.estado IN ('EN_EMERGENCIA', 'EN_SERVICIO') THEN
        RAISE EXCEPTION 'No se puede cambiar el estado mientras el bombero tiene una salida activa.'
            USING ERRCODE = '22023';
    END IF;

    IF p_baja AND v_actor.bombero_id IS NOT NULL AND v_actor.bombero_id = p_id THEN
        RAISE EXCEPTION 'No puedes dar de baja tu propia ficha de personal.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.bombero
    SET estado = CASE WHEN p_baja THEN 'DE_BAJA' ELSE 'DISPONIBLE' END
    WHERE id = p_id;

    IF p_baja THEN
        UPDATE public.usuario SET activo = FALSE WHERE bombero_id = p_id;
    END IF;
END;
$$;

-- ==============================================================================
-- 2. USUARIOS (perfil/rol/vínculo — sincronizado desde servidor con Supabase Auth)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_usuario_perfil(
    p_id INT,
    p_username TEXT,
    p_rol TEXT,
    p_bombero_id INT,
    p_activo BOOLEAN,
    p_auth_user_id UUID DEFAULT NULL,
    p_email TEXT DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario;
    v_username TEXT := btrim(COALESCE(p_username, ''));
    v_email TEXT := NULLIF(btrim(COALESCE(p_email, '')), '');
    v_bombero public.bombero;
    v_res_id INT;
BEGIN
    PERFORM 1 FROM public.usuario ORDER BY id FOR UPDATE;
    v_actor := public.bcbm_exigir_admin();

    IF v_username = '' OR length(v_username) > 50 THEN
        RAISE EXCEPTION 'El nombre de usuario es obligatorio y debe tener máximo 50 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF p_rol NOT IN ('ADMIN', 'DESPACHADOR', 'BOMBERO') THEN
        RAISE EXCEPTION 'Rol inválido.' USING ERRCODE = '22023';
    END IF;
    IF p_rol = 'BOMBERO' AND p_bombero_id IS NULL THEN
        RAISE EXCEPTION 'El rol Bombero requiere una ficha de personal asociada.' USING ERRCODE = '22023';
    END IF;
    IF p_id IS NOT NULL AND p_id = v_actor.id AND (NOT p_activo OR p_rol <> 'ADMIN') THEN
        RAISE EXCEPTION 'No puedes desactivar tu propia cuenta ni quitarte el rol ADMIN.' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (SELECT 1 FROM public.usuario WHERE lower(username) = lower(v_username) AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe una cuenta con ese nombre de usuario.' USING ERRCODE = '23505';
    END IF;

    IF p_bombero_id IS NOT NULL THEN
        SELECT * INTO v_bombero FROM public.bombero WHERE id = p_bombero_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'La ficha de personal seleccionada ya no existe.' USING ERRCODE = '22023';
        END IF;
        IF p_activo AND v_bombero.estado = 'DE_BAJA' THEN
            RAISE EXCEPTION 'No se puede activar una cuenta vinculada a personal de baja.' USING ERRCODE = '22023';
        END IF;
        IF EXISTS (SELECT 1 FROM public.usuario WHERE bombero_id = p_bombero_id AND id <> COALESCE(p_id, -1)) THEN
            RAISE EXCEPTION 'Ese bombero ya tiene otra cuenta de usuario vinculada.' USING ERRCODE = '23505';
        END IF;
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.usuario (username, rol, bombero_id, activo, auth_user_id, email)
        VALUES (v_username, p_rol, p_bombero_id, p_activo, p_auth_user_id, v_email)
        RETURNING id INTO v_res_id;
    ELSE
        UPDATE public.usuario
        SET username = v_username,
            rol = p_rol,
            bombero_id = p_bombero_id,
            activo = p_activo,
            auth_user_id = COALESCE(p_auth_user_id, auth_user_id),
            email = COALESCE(v_email, email)
        WHERE id = p_id
        RETURNING id INTO v_res_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'El usuario ya no existe. Actualiza el listado.' USING ERRCODE = '22023';
        END IF;
    END IF;

    RETURN v_res_id;
END;
$$;

-- ==============================================================================
-- 3. EMERGENCIAS Y ACTAS (incluye despacho inicial atómico opcional)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_emergencia(
    p_id INT,
    p_version BIGINT,
    p_numero_acta TEXT,
    p_fecha_hora TIMESTAMP,
    p_escuadra TEXT,
    p_solicitante TEXT,
    p_telefono TEXT,
    p_direccion TEXT,
    p_descripcion TEXT,
    p_tipo_id INT,
    p_prioridad TEXT,
    p_latitud DOUBLE PRECISION,
    p_longitud DOUBLE PRECISION,
    p_despacho JSONB DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_acta TEXT := NULLIF(btrim(COALESCE(p_numero_acta, '')), '');
    v_escuadra TEXT := NULLIF(btrim(COALESCE(p_escuadra, '')), '');
    v_solicitante TEXT := NULLIF(btrim(COALESCE(p_solicitante, '')), '');
    v_telefono TEXT := NULLIF(btrim(COALESCE(p_telefono, '')), '');
    v_direccion TEXT := NULLIF(btrim(COALESCE(p_direccion, '')), '');
    v_descripcion TEXT := NULLIF(btrim(COALESCE(p_descripcion, '')), '');
    v_prioridad TEXT := NULLIF(btrim(COALESCE(p_prioridad, '')), '');
    v_now TIMESTAMP := public.bcbm_now_managua();
    v_actual public.emergencia;
    v_res_id INT;
    v_despacho_salida TIMESTAMP;
    v_part_ids INT[];
BEGIN
    IF p_fecha_hora IS NULL OR p_fecha_hora > v_now + INTERVAL '2 seconds' THEN
        RAISE EXCEPTION 'La fecha y hora del reporte es obligatoria y no puede ser futura.' USING ERRCODE = '22023';
    END IF;
    IF v_acta IS NOT NULL THEN
        IF length(v_acta) > 30 OR v_acta !~ '^[[:alnum:]][[:alnum:]/._-]*$' THEN
            RAISE EXCEPTION 'El número de acta debe tener máximo 30 caracteres válidos (letras, números y / . _ -).'
                USING ERRCODE = '22023';
        END IF;
    END IF;
    IF v_escuadra IS NOT NULL AND length(v_escuadra) > 100 THEN
        RAISE EXCEPTION 'La escuadra no puede exceder 100 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_solicitante IS NOT NULL AND length(v_solicitante) > 120 THEN
        RAISE EXCEPTION 'El solicitante no puede exceder 120 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_telefono IS NOT NULL THEN
        IF length(v_telefono) > 30 OR v_telefono !~ '^[+0-9 ()-]+$' OR v_telefono !~ '[0-9]' THEN
            RAISE EXCEPTION 'El teléfono contiene caracteres inválidos o carece de dígitos.' USING ERRCODE = '22023';
        END IF;
    END IF;
    IF v_direccion IS NOT NULL AND length(v_direccion) > 200 THEN
        RAISE EXCEPTION 'La dirección no puede exceder 200 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_descripcion IS NOT NULL AND length(v_descripcion) > 1000 THEN
        RAISE EXCEPTION 'La descripción no puede exceder 1000 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_prioridad IS NOT NULL AND v_prioridad NOT IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA') THEN
        RAISE EXCEPTION 'Prioridad inválida.' USING ERRCODE = '22023';
    END IF;
    IF (p_latitud IS NULL) <> (p_longitud IS NULL) THEN
        RAISE EXCEPTION 'Debes proporcionar latitud y longitud juntas o dejar ambas vacías.' USING ERRCODE = '22023';
    END IF;
    IF p_latitud IS NOT NULL AND (p_latitud < -90 OR p_latitud > 90 OR p_longitud < -180 OR p_longitud > 180) THEN
        RAISE EXCEPTION 'Las coordenadas están fuera del rango válido.' USING ERRCODE = '22023';
    END IF;
    IF p_tipo_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.tipo_emergencia WHERE id = p_tipo_id) THEN
        RAISE EXCEPTION 'El tipo de emergencia seleccionado ya no existe.' USING ERRCODE = '22023';
    END IF;

    IF p_id IS NULL THEN
        IF v_acta IS NULL THEN
            RAISE EXCEPTION 'El número de acta es obligatorio al registrar una emergencia.' USING ERRCODE = '22023';
        END IF;
        IF EXISTS (SELECT 1 FROM public.emergencia WHERE lower(numero_acta) = lower(v_acta)) THEN
            RAISE EXCEPTION 'Ya existe un acta con ese número.' USING ERRCODE = '23505';
        END IF;

        INSERT INTO public.emergencia (
            numero_acta, fecha_hora, escuadra, solicitante, telefono, direccion,
            descripcion, tipo_id, prioridad, latitud, longitud, estado, registrado_por
        )
        VALUES (
            v_acta, p_fecha_hora, v_escuadra, v_solicitante, v_telefono, v_direccion,
            v_descripcion, p_tipo_id, v_prioridad, p_latitud, p_longitud, 'REPORTADA', v_actor.id
        )
        RETURNING id INTO v_res_id;

        -- Despacho inicial opcional en la misma transacción
        IF p_despacho IS NOT NULL THEN
            v_despacho_salida := (p_despacho->>'salida')::timestamp;
            IF v_despacho_salida IS NULL OR date_trunc('second', v_despacho_salida) < date_trunc('second', p_fecha_hora) THEN
                RAISE EXCEPTION 'La hora de salida inicial no puede ser anterior a la hora del reporte.'
                    USING ERRCODE = '22023';
            END IF;
            SELECT COALESCE(ARRAY(SELECT (jsonb_array_elements_text(p_despacho->'participantes'))::int), ARRAY[]::INT[])
            INTO v_part_ids;

            PERFORM public._bcbm_crear_salida(
                v_actor.id,
                v_res_id,
                NULL,
                (p_despacho->>'unidadId')::int,
                (p_despacho->>'operadorId')::int,
                NULLIF(p_despacho->>'jefeId', '')::int,
                v_part_ids,
                v_despacho_salida
            );
        END IF;
    ELSE
        SELECT * INTO v_actual FROM public.emergencia WHERE id = p_id FOR UPDATE;
        IF NOT FOUND OR v_actual.version <> p_version THEN
            RAISE EXCEPTION 'El acta cambió o ya no existe. Actualiza el listado e intenta de nuevo.'
                USING ERRCODE = '40001';
        END IF;
        IF v_actual.estado = 'CERRADA' THEN
            RAISE EXCEPTION 'No se puede editar un acta cerrada.' USING ERRCODE = '22023';
        END IF;
        IF v_actual.numero_acta IS NOT NULL AND v_acta IS NULL THEN
            RAISE EXCEPTION 'No se puede borrar el número de acta una vez asignado.' USING ERRCODE = '22023';
        END IF;
        IF v_acta IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.emergencia WHERE lower(numero_acta) = lower(v_acta) AND id <> p_id
        ) THEN
            RAISE EXCEPTION 'Ya existe otro registro con ese número de acta.' USING ERRCODE = '23505';
        END IF;

        UPDATE public.emergencia
        SET numero_acta = v_acta,
            fecha_hora = p_fecha_hora,
            escuadra = v_escuadra,
            solicitante = v_solicitante,
            telefono = v_telefono,
            direccion = v_direccion,
            descripcion = v_descripcion,
            tipo_id = p_tipo_id,
            prioridad = v_prioridad,
            latitud = p_latitud,
            longitud = p_longitud,
            version = version + 1
        WHERE id = p_id
        RETURNING id INTO v_res_id;
    END IF;

    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_eliminar_emergencia(
    p_id INT,
    p_version BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_actual public.emergencia;
BEGIN
    SELECT * INTO v_actual FROM public.emergencia WHERE id = p_id FOR UPDATE;
    IF NOT FOUND OR v_actual.version <> p_version THEN
        RAISE EXCEPTION 'El acta cambió o ya no existe. Actualiza el listado.' USING ERRCODE = '40001';
    END IF;
    IF v_actual.estado <> 'REPORTADA' THEN
        RAISE EXCEPTION 'Solo se pueden eliminar actas en estado Pendiente.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.asignacion WHERE emergencia_id = p_id) THEN
        RAISE EXCEPTION 'No se puede eliminar: existen asignaciones históricas asociadas.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.salida_unidad WHERE emergencia_id = p_id) THEN
        RAISE EXCEPTION 'No se puede eliminar: existen salidas registradas para esta acta.' USING ERRCODE = '22023';
    END IF;

    DELETE FROM public.emergencia WHERE id = p_id;
END;
$$;

-- ==============================================================================
-- 4. DESPACHO, OTROS SERVICIOS, LLEGADA, RETORNO Y CIERRE DE ACTA
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_asignar_unidad(
    p_emergencia_id INT,
    p_unidad_id INT,
    p_operador_id INT,
    p_jefe_id INT,
    p_participantes INT[],
    p_salida TIMESTAMP
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
BEGIN
    RETURN public._bcbm_crear_salida(
        v_actor.id, p_emergencia_id, NULL, p_unidad_id, p_operador_id, p_jefe_id, p_participantes, p_salida
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_registrar_servicio(
    p_escuadra_departamento TEXT,
    p_tipo TEXT,
    p_detalle TEXT,
    p_unidad_id INT,
    p_operador_id INT,
    p_jefe_id INT,
    p_participantes INT[],
    p_salida TIMESTAMP
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_depto TEXT := btrim(COALESCE(p_escuadra_departamento, ''));
    v_tipo TEXT := btrim(COALESCE(p_tipo, ''));
    v_detalle TEXT := btrim(COALESCE(p_detalle, ''));
    v_servicio_id INT;
BEGIN
    IF v_depto = '' OR length(v_depto) > 100 THEN
        RAISE EXCEPTION 'La escuadra o departamento es obligatorio (máx. 100 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF v_tipo = '' OR length(v_tipo) > 100 THEN
        RAISE EXCEPTION 'El tipo de servicio es obligatorio (máx. 100 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF v_detalle = '' OR length(v_detalle) > 4000 THEN
        RAISE EXCEPTION 'El detalle es obligatorio (máx. 4000 caracteres).' USING ERRCODE = '22023';
    END IF;

    PERFORM public._bcbm_validar_catalogo('DEPARTAMENTO', v_depto, NULL);
    PERFORM public._bcbm_validar_catalogo('TIPO_SERVICIO', v_tipo, NULL);

    INSERT INTO public.otro_servicio (escuadra_departamento, tipo, detalle)
    VALUES (v_depto, v_tipo, v_detalle)
    RETURNING id INTO v_servicio_id;

    RETURN public._bcbm_crear_salida(
        v_actor.id, NULL, v_servicio_id, p_unidad_id, p_operador_id, p_jefe_id, p_participantes, p_salida
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_marcar_llegada(
    p_salida_id INT,
    p_fecha TIMESTAMP
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_unidad_id INT;
    v_salida public.salida_unidad;
    v_now TIMESTAMP := public.bcbm_now_managua();
BEGIN
    SELECT unidad_id INTO v_unidad_id FROM public.salida_unidad WHERE id = p_salida_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La salida no existe.' USING ERRCODE = '22023';
    END IF;

    PERFORM 1 FROM public.unidad WHERE id = v_unidad_id FOR UPDATE;
    SELECT * INTO v_salida FROM public.salida_unidad WHERE id = p_salida_id FOR UPDATE;

    IF v_salida.emergencia_id IS NULL THEN
        RAISE EXCEPTION 'Otros servicios solo registran salida y entrada.' USING ERRCODE = '22023';
    END IF;
    IF v_salida.llegada IS NOT NULL OR v_salida.retorno IS NOT NULL THEN
        RAISE EXCEPTION 'La llegada o el retorno de esta salida ya fueron registrados.' USING ERRCODE = '22023';
    END IF;
    IF p_fecha IS NULL OR p_fecha < v_salida.salida THEN
        RAISE EXCEPTION 'La llegada no puede ser anterior a la salida.' USING ERRCODE = '22023';
    END IF;
    IF p_fecha > v_now + INTERVAL '2 seconds' THEN
        RAISE EXCEPTION 'La fecha y hora de llegada no puede ser futura.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.salida_unidad SET llegada = p_fecha WHERE id = p_salida_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_registrar_retorno(
    p_salida_id INT,
    p_fecha TIMESTAMP
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_unidad_id INT;
    v_salida public.salida_unidad;
    v_now TIMESTAMP := public.bcbm_now_managua();
    v_ref TIMESTAMP;
    v_bid INT;
    v_bombero public.bombero;
BEGIN
    SELECT unidad_id INTO v_unidad_id FROM public.salida_unidad WHERE id = p_salida_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La salida no existe.' USING ERRCODE = '22023';
    END IF;

    PERFORM 1 FROM public.unidad WHERE id = v_unidad_id FOR UPDATE;
    SELECT * INTO v_salida FROM public.salida_unidad WHERE id = p_salida_id FOR UPDATE;

    IF v_salida.retorno IS NOT NULL THEN
        RAISE EXCEPTION 'El retorno de esta salida ya fue registrado.' USING ERRCODE = '22023';
    END IF;
    IF v_salida.emergencia_id IS NOT NULL AND v_salida.llegada IS NULL THEN
        RAISE EXCEPTION 'Registre primero la llegada de la unidad.' USING ERRCODE = '22023';
    END IF;

    v_ref := COALESCE(v_salida.llegada, v_salida.salida);
    IF p_fecha IS NULL OR p_fecha < v_ref THEN
        RAISE EXCEPTION 'El retorno no puede ser anterior al último movimiento registrado.' USING ERRCODE = '22023';
    END IF;
    IF p_fecha > v_now + INTERVAL '2 seconds' THEN
        RAISE EXCEPTION 'La fecha y hora de retorno no puede ser futura.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.salida_unidad SET retorno = p_fecha WHERE id = p_salida_id;
    UPDATE public.unidad SET estado = 'DISPONIBLE' WHERE id = v_unidad_id;

    -- Liberar únicamente a los participantes que no tengan otra salida abierta y no estén DE_BAJA
    FOR v_bid IN
        SELECT bombero_id FROM public.salida_participante
        WHERE salida_id = p_salida_id
        ORDER BY bombero_id
    LOOP
        SELECT * INTO v_bombero FROM public.bombero WHERE id = v_bid FOR UPDATE;
        IF v_bombero.estado <> 'DE_BAJA' AND NOT EXISTS (
            SELECT 1
            FROM public.salida_unidad s
            JOIN public.salida_participante sp ON sp.salida_id = s.id
            WHERE sp.bombero_id = v_bid AND s.retorno IS NULL
        ) THEN
            UPDATE public.bombero SET estado = 'DISPONIBLE' WHERE id = v_bid;
        END IF;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cerrar_emergencia(
    p_emergencia_id INT,
    p_version BIGINT,
    p_descripcion_final TEXT,
    p_resultado TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_em public.emergencia;
    v_desc TEXT := NULLIF(btrim(COALESCE(p_descripcion_final, '')), '');
    v_now TIMESTAMP := public.bcbm_now_managua();
BEGIN
    SELECT * INTO v_em FROM public.emergencia WHERE id = p_emergencia_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La emergencia no existe.' USING ERRCODE = '22023';
    END IF;
    IF v_em.estado = 'CERRADA' THEN
        RAISE EXCEPTION 'La emergencia ya está cerrada.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.salida_unidad WHERE emergencia_id = p_emergencia_id AND retorno IS NULL) THEN
        RAISE EXCEPTION 'Hay unidades que siguen fuera. Registre sus retornos antes de cerrar.'
            USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.asignacion WHERE emergencia_id = p_emergencia_id) THEN
        RAISE EXCEPTION 'Esta emergencia tiene asignaciones antiguas; revise sus retornos antes de migrarla al nuevo despacho.'
            USING ERRCODE = '22023';
    END IF;

    IF p_version IS NOT NULL THEN
        IF v_em.version <> p_version THEN
            RAISE EXCEPTION 'El acta cambió. Vuelva a abrirla antes de cerrar.' USING ERRCODE = '40001';
        END IF;
        IF p_resultado IS NULL OR p_resultado NOT IN ('ATENDIDA', 'FALSA_ALARMA', 'NO_ATENDIDA') THEN
            RAISE EXCEPTION 'Selecciona el resultado de la emergencia.' USING ERRCODE = '22023';
        END IF;
        IF v_desc IS NULL OR length(v_desc) > 1000 THEN
            RAISE EXCEPTION 'La descripción final es obligatoria (máx. 1000 caracteres).' USING ERRCODE = '22023';
        END IF;
    ELSIF v_em.numero_acta IS NOT NULL THEN
        RAISE EXCEPTION 'Cierre el acta desde su ficha para guardar el resultado y la descripción final.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.emergencia
    SET estado = 'CERRADA',
        descripcion_final = COALESCE(v_desc, descripcion_final),
        resultado = COALESCE(p_resultado, resultado),
        fecha_cierre = GREATEST(v_em.fecha_hora, v_now),
        version = version + 1
    WHERE id = p_emergencia_id;
END;
$$;

-- ==============================================================================
-- 5. UNIDADES Y DOTACIÓN PARCIAL
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_unidad(
    p_id INT,
    p_codigo TEXT,
    p_tipo TEXT,
    p_estado TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_codigo TEXT := btrim(COALESCE(p_codigo, ''));
    v_tipo TEXT := btrim(COALESCE(p_tipo, ''));
    v_actual public.unidad;
    v_res_id INT;
BEGIN
    IF v_codigo = '' OR length(v_codigo) > 20 THEN
        RAISE EXCEPTION 'El código es obligatorio (máx. 20 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF v_tipo = '' OR length(v_tipo) > 30 THEN
        RAISE EXCEPTION 'El tipo de unidad es obligatorio (máx. 30 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF p_estado NOT IN ('DISPONIBLE', 'MANTENIMIENTO') THEN
        RAISE EXCEPTION 'El despacho controla el estado de las unidades en salida.' USING ERRCODE = '22023';
    END IF;

    IF p_id IS NOT NULL THEN
        SELECT * INTO v_actual FROM public.unidad WHERE id = p_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'La unidad ya no existe. Actualiza el listado.' USING ERRCODE = '22023';
        END IF;
        IF v_actual.estado IN ('EN_EMERGENCIA', 'EN_SERVICIO') THEN
            RAISE EXCEPTION 'La unidad se encuentra fuera. Registra su retorno antes de editarla.' USING ERRCODE = '22023';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM public.unidad WHERE codigo = v_codigo AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe una unidad con ese código.' USING ERRCODE = '23505';
    END IF;

    PERFORM public._bcbm_validar_catalogo('TIPO_UNIDAD', v_tipo, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.tipo END);

    IF p_id IS NULL THEN
        INSERT INTO public.unidad (codigo, tipo, estado)
        VALUES (v_codigo, v_tipo, p_estado)
        RETURNING id INTO v_res_id;
    ELSE
        UPDATE public.unidad
        SET codigo = v_codigo, tipo = v_tipo, estado = p_estado
        WHERE id = p_id
        RETURNING id INTO v_res_id;
    END IF;

    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_mover_equipo(
    p_unidad_id INT,
    p_equipo_id INT,
    p_cantidad INT,
    p_asignar BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_equipo public.equipo;
    v_unidad public.unidad;
    v_dot public.dotacion_equipo;
    v_asignado INT;
    v_disponible INT;
BEGIN
    IF p_cantidad IS NULL OR p_cantidad < 1 THEN
        RAISE EXCEPTION 'La cantidad debe ser al menos 1.' USING ERRCODE = '22023';
    END IF;

    -- Orden consistente: equipo -> unidad
    SELECT * INTO v_equipo FROM public.equipo WHERE id = p_equipo_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El equipo ya no existe.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_unidad FROM public.unidad WHERE id = p_unidad_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La unidad ya no existe.' USING ERRCODE = '22023';
    END IF;

    IF v_unidad.estado IN ('EN_EMERGENCIA', 'EN_SERVICIO') THEN
        RAISE EXCEPTION 'Registra el retorno antes de cambiar la dotación.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_dot FROM public.dotacion_equipo
    WHERE equipo_id = p_equipo_id AND unidad_id = p_unidad_id
    FOR UPDATE;

    IF p_asignar THEN
        IF v_equipo.estado <> 'OPERATIVO' THEN
            RAISE EXCEPTION 'Solo se pueden asignar recursos en estado Operativo.' USING ERRCODE = '22023';
        END IF;
        SELECT COALESCE(SUM(cantidad), 0) INTO v_asignado
        FROM public.dotacion_equipo WHERE equipo_id = p_equipo_id;
        v_disponible := v_equipo.cantidad - v_asignado;

        IF p_cantidad > v_disponible THEN
            RAISE EXCEPTION 'Solo hay % pieza(s) disponibles para asignar.', GREATEST(0, v_disponible)
                USING ERRCODE = '22023';
        END IF;

        IF v_dot.id IS NULL THEN
            INSERT INTO public.dotacion_equipo (equipo_id, unidad_id, cantidad)
            VALUES (p_equipo_id, p_unidad_id, p_cantidad);
        ELSE
            UPDATE public.dotacion_equipo
            SET cantidad = cantidad + p_cantidad
            WHERE id = v_dot.id;
        END IF;
    ELSE
        IF v_dot.id IS NULL THEN
            RAISE EXCEPTION 'El recurso ya no pertenece a esa unidad.' USING ERRCODE = '22023';
        END IF;
        IF p_cantidad > v_dot.cantidad THEN
            RAISE EXCEPTION 'La unidad solo tiene % pieza(s) asignadas de este recurso.', v_dot.cantidad
                USING ERRCODE = '22023';
        END IF;
        IF p_cantidad = v_dot.cantidad THEN
            DELETE FROM public.dotacion_equipo WHERE id = v_dot.id;
        ELSE
            UPDATE public.dotacion_equipo
            SET cantidad = cantidad - p_cantidad
            WHERE id = v_dot.id;
        END IF;
    END IF;
END;
$$;

-- ==============================================================================
-- 6. EQUIPOS Y MANTENIMIENTO
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_equipo(
    p_id INT,
    p_nombre TEXT,
    p_categoria TEXT,
    p_cantidad INT,
    p_estado TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_nombre TEXT := btrim(COALESCE(p_nombre, ''));
    v_categoria TEXT := btrim(COALESCE(p_categoria, ''));
    v_actual public.equipo;
    v_asignado INT;
    v_res_id INT;
BEGIN
    IF v_nombre = '' OR length(v_nombre) > 100 THEN
        RAISE EXCEPTION 'El nombre del equipo es obligatorio (máx. 100 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF v_categoria = '' OR length(v_categoria) > 40 THEN
        RAISE EXCEPTION 'La categoría es obligatoria (máx. 40 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF p_cantidad IS NULL OR p_cantidad < 0 THEN
        RAISE EXCEPTION 'La cantidad debe ser un entero mayor o igual a 0.' USING ERRCODE = '22023';
    END IF;
    IF p_estado NOT IN ('OPERATIVO', 'EN_REPARACION', 'BAJA') THEN
        RAISE EXCEPTION 'Estado de equipo inválido.' USING ERRCODE = '22023';
    END IF;

    IF p_id IS NOT NULL THEN
        SELECT * INTO v_actual FROM public.equipo WHERE id = p_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'El equipo ya no existe. Actualiza el listado.' USING ERRCODE = '22023';
        END IF;
        SELECT COALESCE(SUM(cantidad), 0) INTO v_asignado
        FROM public.dotacion_equipo WHERE equipo_id = p_id;
        IF p_cantidad < v_asignado THEN
            RAISE EXCEPTION 'No puedes reducir la cantidad por debajo de las % piezas asignadas a unidades.', v_asignado
                USING ERRCODE = '22023';
        END IF;
        IF v_asignado > 0 AND p_estado <> 'OPERATIVO' THEN
            RAISE EXCEPTION 'Retira primero las % piezas asignadas a unidades antes de cambiar el estado.', v_asignado
                USING ERRCODE = '22023';
        END IF;
    END IF;

    PERFORM public._bcbm_validar_catalogo('CATEGORIA_EQUIPO', v_categoria, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.categoria END);

    IF p_id IS NULL THEN
        INSERT INTO public.equipo (nombre, categoria, cantidad, estado)
        VALUES (v_nombre, v_categoria, p_cantidad, p_estado)
        RETURNING id INTO v_res_id;
    ELSE
        UPDATE public.equipo
        SET nombre = v_nombre, categoria = v_categoria, cantidad = p_cantidad, estado = p_estado
        WHERE id = p_id
        RETURNING id INTO v_res_id;
    END IF;

    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_registrar_mantenimiento(
    p_equipo_id INT,
    p_fecha DATE,
    p_descripcion TEXT,
    p_proxima_fecha DATE
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_equipo public.equipo;
    v_desc TEXT := btrim(COALESCE(p_descripcion, ''));
    v_res_id INT;
BEGIN
    IF p_fecha IS NULL OR p_fecha > public.bcbm_today_managua() THEN
        RAISE EXCEPTION 'La fecha del trabajo es obligatoria y no puede ser futura.' USING ERRCODE = '22023';
    END IF;
    IF v_desc = '' OR length(v_desc) > 5000 THEN
        RAISE EXCEPTION 'La descripción del trabajo es obligatoria (máx. 5000 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF p_proxima_fecha IS NOT NULL AND p_proxima_fecha < p_fecha THEN
        RAISE EXCEPTION 'La próxima fecha no puede ser anterior a la fecha del trabajo.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_equipo FROM public.equipo WHERE id = p_equipo_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El equipo ya no existe.' USING ERRCODE = '22023';
    END IF;
    IF v_equipo.estado = 'BAJA' THEN
        RAISE EXCEPTION 'No se puede registrar mantenimiento a un equipo dado de baja.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.mantenimiento_equipo (equipo_id, fecha, descripcion, proxima_fecha, registrado_por)
    VALUES (p_equipo_id, p_fecha, v_desc, p_proxima_fecha, v_actor.id)
    RETURNING id INTO v_res_id;

    IF v_equipo.ultimo_mantenimiento IS NULL OR p_fecha > v_equipo.ultimo_mantenimiento THEN
        UPDATE public.equipo SET ultimo_mantenimiento = p_fecha WHERE id = p_equipo_id;
    END IF;

    RETURN v_res_id;
END;
$$;

-- ==============================================================================
-- 7. CONFIGURACIÓN GENERAL (Catálogos, Operadores, Tipos de Emergencia)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.rpc_guardar_opcion_catalogo(
    p_id INT,
    p_version BIGINT,
    p_grupo TEXT,
    p_nombre TEXT,
    p_activo BOOLEAN
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_nombre TEXT := btrim(COALESCE(p_nombre, ''));
    v_limite INT;
    v_actual public.opcion_catalogo;
    v_en_uso BOOLEAN := FALSE;
    v_res_id INT;
BEGIN
    v_limite := CASE p_grupo
        WHEN 'RANGO' THEN 40
        WHEN 'COMPANIA' THEN 80
        WHEN 'CATEGORIA_EQUIPO' THEN 40
        WHEN 'TIPO_UNIDAD' THEN 30
        WHEN 'DEPARTAMENTO' THEN 100
        WHEN 'TIPO_SERVICIO' THEN 100
        ELSE NULL
    END;
    IF v_limite IS NULL THEN
        RAISE EXCEPTION 'Grupo de catálogo inválido.' USING ERRCODE = '22023';
    END IF;
    IF v_nombre = '' OR length(v_nombre) > v_limite THEN
        RAISE EXCEPTION 'El nombre es obligatorio y debe tener máximo % caracteres.', v_limite USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.opcion_catalogo
        WHERE grupo = p_grupo AND lower(nombre) = lower(v_nombre) AND id <> COALESCE(p_id, -1)
    ) THEN
        RAISE EXCEPTION 'Ya existe esa opción en el catálogo.' USING ERRCODE = '23505';
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
        VALUES (p_grupo, v_nombre, COALESCE(p_activo, TRUE))
        RETURNING id INTO v_res_id;
    ELSE
        SELECT * INTO v_actual FROM public.opcion_catalogo WHERE id = p_id FOR UPDATE;
        IF NOT FOUND OR v_actual.version <> p_version OR v_actual.grupo <> p_grupo THEN
            RAISE EXCEPTION 'La opción cambió o ya no existe. Actualiza la lista.' USING ERRCODE = '40001';
        END IF;

        IF v_actual.nombre <> v_nombre THEN
            v_en_uso := CASE p_grupo
                WHEN 'RANGO' THEN EXISTS (SELECT 1 FROM public.bombero WHERE rango = v_actual.nombre)
                WHEN 'COMPANIA' THEN EXISTS (SELECT 1 FROM public.bombero WHERE compania = v_actual.nombre)
                WHEN 'CATEGORIA_EQUIPO' THEN EXISTS (SELECT 1 FROM public.equipo WHERE categoria = v_actual.nombre)
                WHEN 'TIPO_UNIDAD' THEN EXISTS (SELECT 1 FROM public.unidad WHERE tipo = v_actual.nombre)
                WHEN 'DEPARTAMENTO' THEN EXISTS (SELECT 1 FROM public.otro_servicio WHERE escuadra_departamento = v_actual.nombre)
                WHEN 'TIPO_SERVICIO' THEN EXISTS (SELECT 1 FROM public.otro_servicio WHERE tipo = v_actual.nombre)
                ELSE FALSE
            END;
            IF v_en_uso THEN
                RAISE EXCEPTION 'Esta opción ya está en uso en registros históricos. Desactívala y crea una nueva en lugar de renombrarla.'
                    USING ERRCODE = '22023';
            END IF;
        END IF;

        UPDATE public.opcion_catalogo
        SET nombre = v_nombre, activo = COALESCE(p_activo, TRUE), version = version + 1
        WHERE id = p_id
        RETURNING id INTO v_res_id;
    END IF;

    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_guardar_operador(
    p_bombero_id INT,
    p_todas BOOLEAN,
    p_unidades INT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_uid INT;
    v_uniques INT[];
BEGIN
    PERFORM 1 FROM public.bombero WHERE id = p_bombero_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El bombero seleccionado ya no existe.' USING ERRCODE = '22023';
    END IF;

    SELECT ARRAY(SELECT DISTINCT x FROM unnest(COALESCE(p_unidades, ARRAY[]::INT[])) AS x WHERE x IS NOT NULL)
    INTO v_uniques;

    FOREACH v_uid IN ARRAY v_uniques
    LOOP
        IF NOT EXISTS (SELECT 1 FROM public.unidad WHERE id = v_uid) THEN
            RAISE EXCEPTION 'Una de las unidades seleccionadas ya no existe.' USING ERRCODE = '22023';
        END IF;
    END LOOP;

    UPDATE public.bombero SET operador_todas = COALESCE(p_todas, FALSE) WHERE id = p_bombero_id;
    DELETE FROM public.operador_unidad WHERE bombero_id = p_bombero_id;

    IF NOT COALESCE(p_todas, FALSE) AND array_length(v_uniques, 1) IS NOT NULL THEN
        INSERT INTO public.operador_unidad (bombero_id, unidad_id)
        SELECT p_bombero_id, unnest(v_uniques);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_guardar_tipo_emergencia(
    p_id INT,
    p_version BIGINT,
    p_nombre TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_nombre TEXT := btrim(COALESCE(p_nombre, ''));
    v_actual public.tipo_emergencia;
    v_res_id INT;
BEGIN
    IF v_nombre = '' OR length(v_nombre) > 60 THEN
        RAISE EXCEPTION 'El nombre del tipo de emergencia es obligatorio (máx. 60 caracteres).' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.tipo_emergencia WHERE nombre = v_nombre AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe un tipo de emergencia con ese nombre.' USING ERRCODE = '23505';
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.tipo_emergencia (nombre) VALUES (v_nombre) RETURNING id INTO v_res_id;
    ELSE
        SELECT * INTO v_actual FROM public.tipo_emergencia WHERE id = p_id FOR UPDATE;
        IF NOT FOUND OR v_actual.version <> p_version THEN
            RAISE EXCEPTION 'El tipo de emergencia cambió o ya no existe.' USING ERRCODE = '40001';
        END IF;
        UPDATE public.tipo_emergencia SET nombre = v_nombre, version = version + 1 WHERE id = p_id RETURNING id INTO v_res_id;
    END IF;
    RETURN v_res_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_eliminar_tipo_emergencia(
    p_id INT,
    p_version BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_actual public.tipo_emergencia;
BEGIN
    SELECT * INTO v_actual FROM public.tipo_emergencia WHERE id = p_id FOR UPDATE;
    IF NOT FOUND OR v_actual.version <> p_version THEN
        RAISE EXCEPTION 'El tipo de emergencia cambió o ya no existe.' USING ERRCODE = '40001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.emergencia WHERE tipo_id = p_id) THEN
        RAISE EXCEPTION 'No se puede eliminar: existen actas asociadas a este tipo de emergencia.' USING ERRCODE = '22023';
    END IF;
    DELETE FROM public.tipo_emergencia WHERE id = p_id;
END;
$$;

-- Permisos de ejecución: nunca exponer funciones operacionales a PUBLIC/anon
REVOKE ALL ON FUNCTION public._bcbm_validar_catalogo(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._bcbm_crear_salida(INT, INT, INT, INT, INT, INT, INT[], TIMESTAMP) FROM PUBLIC;

DO $$
DECLARE
    fn TEXT;
BEGIN
    FOREACH fn IN ARRAY ARRAY[
        'public.rpc_guardar_bombero(INT, TEXT, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT)',
        'public.rpc_cambiar_baja_bombero(INT, BOOLEAN)',
        'public.rpc_guardar_usuario_perfil(INT, TEXT, TEXT, INT, BOOLEAN, UUID, TEXT)',
        'public.rpc_guardar_emergencia(INT, BIGINT, TEXT, TIMESTAMP, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, JSONB)',
        'public.rpc_eliminar_emergencia(INT, BIGINT)',
        'public.rpc_asignar_unidad(INT, INT, INT, INT, INT[], TIMESTAMP)',
        'public.rpc_registrar_servicio(TEXT, TEXT, TEXT, INT, INT, INT, INT[], TIMESTAMP)',
        'public.rpc_marcar_llegada(INT, TIMESTAMP)',
        'public.rpc_registrar_retorno(INT, TIMESTAMP)',
        'public.rpc_cerrar_emergencia(INT, BIGINT, TEXT, TEXT)',
        'public.rpc_guardar_unidad(INT, TEXT, TEXT, TEXT)',
        'public.rpc_mover_equipo(INT, INT, INT, BOOLEAN)',
        'public.rpc_guardar_equipo(INT, TEXT, TEXT, INT, TEXT)',
        'public.rpc_registrar_mantenimiento(INT, DATE, TEXT, DATE)',
        'public.rpc_guardar_opcion_catalogo(INT, BIGINT, TEXT, TEXT, BOOLEAN)',
        'public.rpc_guardar_operador(INT, BOOLEAN, INT[])',
        'public.rpc_guardar_tipo_emergencia(INT, BIGINT, TEXT)',
        'public.rpc_eliminar_tipo_emergencia(INT, BIGINT)'
    ]
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC;', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role;', fn);
    END LOOP;
END $$;

-- <<< FIN: supabase/migrations/202612160003_bcbm_rpc_operaciones.sql

-- >>> INICIO: supabase/migrations/202612160004_bcbm_rpc_reportes.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 004: Funciones RPC de Inicio y Reportes
-- Conserva exactamente los criterios temporales, totales, porcentajes y reglas
-- antiduplicación de InicioService, ReporteCabinaService, ReporteEmergenciasService,
-- ReporteEquiposService y ReportePersonalService.
-- ==============================================================================

-- 1. RESUMEN DE INICIO (institucional para ADMIN/DESPACHADOR; ficha personal para BOMBERO)
CREATE OR REPLACE FUNCTION public.rpc_inicio_resumen()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_usuario();
    v_hoy DATE := public.bcbm_today_managua();
    v_bombero public.bombero;
    v_emergencias_activas BIGINT;
    v_emergencias_hoy BIGINT;
    v_unidades_total BIGINT;
    v_unidades_disp BIGINT;
    v_personal_activo BIGINT;
    v_personal_disp BIGINT;
    v_piezas_inv BIGINT;
    v_piezas_rep BIGINT;
    v_semana JSONB;
    v_estado_unidades JSONB;
    v_recientes JSONB;
    v_mantenimientos JSONB;
BEGIN
    IF v_actor.rol = 'BOMBERO' THEN
        SELECT * INTO v_bombero FROM public.bombero WHERE id = v_actor.bombero_id;
        RETURN jsonb_build_object(
            'institucional', FALSE,
            'username', v_actor.username,
            'rol', v_actor.rol,
            'nombrePersonal', CASE WHEN v_bombero.id IS NULL THEN v_actor.username ELSE v_bombero.nombre || ' ' || v_bombero.apellido END,
            'rangoPersonal', v_bombero.rango,
            'companiaPersonal', v_bombero.compania,
            'escuadraPersonal', v_bombero.escuadra,
            'estadoPersonal', COALESCE(v_bombero.estado, 'DISPONIBLE'),
            'fechaCorte', v_hoy
        );
    END IF;

    SELECT count(*) INTO v_emergencias_activas FROM public.emergencia WHERE estado <> 'CERRADA';
    SELECT count(*) INTO v_emergencias_hoy FROM public.emergencia
    WHERE fecha_hora >= v_hoy::timestamp AND fecha_hora < (v_hoy + 1)::timestamp;

    SELECT count(*), count(*) FILTER (WHERE estado = 'DISPONIBLE')
    INTO v_unidades_total, v_unidades_disp
    FROM public.unidad;

    SELECT count(*) FILTER (WHERE estado <> 'DE_BAJA'),
           count(*) FILTER (WHERE estado = 'DISPONIBLE')
    INTO v_personal_activo, v_personal_disp
    FROM public.bombero;

    SELECT COALESCE(sum(cantidad) FILTER (WHERE estado <> 'BAJA'), 0),
           COALESCE(sum(cantidad) FILTER (WHERE estado = 'EN_REPARACION'), 0)
    INTO v_piezas_inv, v_piezas_rep
    FROM public.equipo;

    -- Emergencias últimos 7 días (rellenando días con 0)
    SELECT COALESCE(jsonb_agg(jsonb_build_object('fecha', d.dia, 'cantidad', COALESCE(c.cnt, 0)) ORDER BY d.dia), '[]'::jsonb)
    INTO v_semana
    FROM generate_series(v_hoy - 6, v_hoy, INTERVAL '1 day') AS d(dia)
    LEFT JOIN (
        SELECT fecha_hora::date AS dia, count(*) AS cnt
        FROM public.emergencia
        WHERE fecha_hora >= (v_hoy - 6)::timestamp AND fecha_hora < (v_hoy + 1)::timestamp
        GROUP BY fecha_hora::date
    ) c ON c.dia = d.dia::date;

    -- Distribución de unidades por estado
    SELECT COALESCE(jsonb_agg(jsonb_build_object('estado', estado, 'cantidad', cnt) ORDER BY estado), '[]'::jsonb)
    INTO v_estado_unidades
    FROM (
        SELECT estado, count(*) AS cnt FROM public.unidad GROUP BY estado
    ) u;

    -- Top 3 emergencias recientes
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
    INTO v_recientes
    FROM (
        SELECT e.id,
               COALESCE(e.numero_acta, 'Acta #' || e.id) AS acta,
               COALESCE(t.nombre, 'Sin clasificar') AS tipo,
               COALESCE(NULLIF(e.direccion, ''), 'Sin dirección') AS direccion,
               e.estado,
               e.prioridad,
               e.fecha_hora AS fecha
        FROM public.emergencia e
        LEFT JOIN public.tipo_emergencia t ON t.id = e.tipo_id
        ORDER BY e.fecha_hora DESC, e.id DESC
        LIMIT 3
    ) r;

    -- Top 3 mantenimientos próximos (hoy .. hoy + 30 días, equipos no dados de baja)
    SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb)
    INTO v_mantenimientos
    FROM (
        SELECT me.id,
               eq.nombre AS equipo,
               me.proxima_fecha AS proximaFecha,
               COALESCE(NULLIF(me.descripcion, ''), 'Mantenimiento programado') AS descripcion
        FROM public.mantenimiento_equipo me
        JOIN public.equipo eq ON eq.id = me.equipo_id
        WHERE eq.estado <> 'BAJA'
          AND me.proxima_fecha BETWEEN v_hoy AND (v_hoy + 30)
        ORDER BY me.proxima_fecha ASC, me.id ASC
        LIMIT 3
    ) m;

    RETURN jsonb_build_object(
        'institucional', TRUE,
        'username', v_actor.username,
        'rol', v_actor.rol,
        'fechaCorte', v_hoy,
        'emergenciasActivas', v_emergencias_activas,
        'emergenciasHoy', v_emergencias_hoy,
        'unidadesTotal', v_unidades_total,
        'unidadesDisponibles', v_unidades_disp,
        'personalActivo', v_personal_activo,
        'personalDisponible', v_personal_disp,
        'piezasInventario', v_piezas_inv,
        'piezasReparacion', v_piezas_rep,
        'emergenciasSemana', v_semana,
        'estadoUnidades', v_estado_unidades,
        'recientes', v_recientes,
        'mantenimientos', v_mantenimientos
    );
END;
$$;

-- 2. REPORTE DE CABINA (Unidades, Emergencias, Personal)
CREATE OR REPLACE FUNCTION public.rpc_reporte_cabina(
    p_desde DATE,
    p_hasta DATE
)
RETURNS TABLE (
    seccion TEXT,
    grupo TEXT,
    tipo TEXT,
    cantidad BIGINT,
    total BIGINT,
    porcentaje DOUBLE PRECISION
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_desde_ts TIMESTAMP;
    v_hasta_ts TIMESTAMP;
BEGIN
    IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
        RAISE EXCEPTION 'La fecha inicial debe ser anterior o igual a la fecha final.' USING ERRCODE = '22023';
    END IF;
    v_desde_ts := p_desde::timestamp;
    v_hasta_ts := (p_hasta + 1)::timestamp;

    RETURN QUERY
    WITH movimientos AS (
        SELECT s.id,
               s.unidad_id,
               CASE
                   WHEN s.emergencia_id IS NOT NULL
                       THEN concat('Emergencia · ', COALESCE(t.nombre, 'Sin clasificar'))
                   ELSE concat('Servicio · ', initcap(replace(o.tipo, '_', ' ')))
               END AS tipo
        FROM public.salida_unidad s
        LEFT JOIN public.emergencia e ON e.id = s.emergencia_id
        LEFT JOIN public.tipo_emergencia t ON t.id = e.tipo_id
        LEFT JOIN public.otro_servicio o ON o.id = s.otro_servicio_id
        WHERE s.salida >= v_desde_ts AND s.salida < v_hasta_ts
    ),
    filas AS (
        SELECT 'Unidades'::text AS seccion,
               u.codigo::text AS grupo,
               COALESCE(m.tipo, 'Sin salidas')::text AS tipo,
               count(m.id)::bigint AS cantidad,
               sum(count(m.id)) OVER (PARTITION BY u.id)::bigint AS total
        FROM public.unidad u
        LEFT JOIN movimientos m ON m.unidad_id = u.id
        GROUP BY u.id, u.codigo, m.tipo

        UNION ALL

        SELECT 'Personal'::text,
               concat(b.rango, ' ', b.nombre, ' ', b.apellido, ' (#', b.id, ')')::text,
               m.tipo::text,
               count(*)::bigint,
               sum(count(*)) OVER (PARTITION BY b.id)::bigint
        FROM movimientos m
        JOIN public.salida_participante sp ON sp.salida_id = m.id
        JOIN public.bombero b ON b.id = sp.bombero_id
        GROUP BY b.id, b.rango, b.nombre, b.apellido, m.tipo
    ),
    actas AS (
        SELECT COALESCE(t.nombre, 'Sin clasificar')::text AS grupo,
               count(*)::bigint AS cantidad
        FROM public.emergencia e
        LEFT JOIN public.tipo_emergencia t ON t.id = e.tipo_id
        WHERE e.fecha_hora >= v_desde_ts AND e.fecha_hora < v_hasta_ts
        GROUP BY t.id, t.nombre
    ),
    emergencias AS (
        SELECT 'Emergencias'::text AS seccion,
               a.grupo,
               'Actas registradas'::text AS tipo,
               a.cantidad,
               sum(a.cantidad) OVER ()::bigint AS total,
               CASE WHEN sum(a.cantidad) OVER () = 0 THEN 0.0
                    ELSE a.cantidad::double precision / sum(a.cantidad) OVER () END AS porcentaje
        FROM actas a
    ),
    unidas AS (
        SELECT f.seccion, f.grupo, f.tipo, f.cantidad, f.total,
               CASE WHEN f.total = 0 THEN 0.0
                    ELSE f.cantidad::double precision / f.total END AS porcentaje
        FROM filas f
        UNION ALL
        SELECT e.seccion, e.grupo, e.tipo, e.cantidad, e.total, e.porcentaje
        FROM emergencias e
    )
    SELECT u.seccion, u.grupo, u.tipo, u.cantidad, u.total, u.porcentaje
    FROM unidas u
    ORDER BY u.seccion, u.total DESC, u.grupo, u.cantidad DESC, u.tipo;
END;
$$;

-- 3. REPORTE DE EMERGENCIAS (actas del período + conteo de abiertas anteriores)
CREATE OR REPLACE FUNCTION public.rpc_reporte_emergencias(
    p_desde DATE,
    p_hasta DATE,
    p_tipo_id INT DEFAULT NULL,
    p_prioridad TEXT DEFAULT NULL,
    p_estado TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_desde_ts TIMESTAMP;
    v_hasta_ts TIMESTAMP;
    v_generado TIMESTAMP := public.bcbm_now_managua();
    v_actas JSONB;
    v_anteriores BIGINT := 0;
BEGIN
    IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
        RAISE EXCEPTION 'Selecciona fechas válidas: Desde no puede ser posterior a Hasta.' USING ERRCODE = '22023';
    END IF;
    v_desde_ts := p_desde::timestamp;
    v_hasta_ts := (p_hasta + 1)::timestamp;

    SELECT COALESCE(jsonb_agg(row_to_json(x)), '[]'::jsonb)
    INTO v_actas
    FROM (
        SELECT e.id,
               e.numero_acta AS numero,
               e.fecha_hora AS apertura,
               COALESCE(t.nombre, 'Sin clasificar') AS tipo,
               e.prioridad,
               e.estado,
               e.direccion,
               e.resultado,
               e.fecha_cierre AS cierre
        FROM public.emergencia e
        LEFT JOIN public.tipo_emergencia t ON t.id = e.tipo_id
        WHERE e.fecha_hora >= v_desde_ts
          AND e.fecha_hora < v_hasta_ts
          AND (p_tipo_id IS NULL OR e.tipo_id = p_tipo_id)
          AND (p_prioridad IS NULL OR e.prioridad = p_prioridad)
          AND (p_estado IS NULL OR e.estado = p_estado)
        ORDER BY e.fecha_hora DESC, e.id DESC
    ) x;

    IF p_estado IS DISTINCT FROM 'CERRADA' THEN
        SELECT count(*) INTO v_anteriores
        FROM public.emergencia e
        WHERE e.fecha_hora < v_desde_ts
          AND e.estado <> 'CERRADA'
          AND (p_tipo_id IS NULL OR e.tipo_id = p_tipo_id)
          AND (p_prioridad IS NULL OR e.prioridad = p_prioridad)
          AND (p_estado IS NULL OR e.estado = p_estado);
    END IF;

    RETURN jsonb_build_object(
        'generado', v_generado,
        'abiertasAnteriores', v_anteriores,
        'actas', v_actas
    );
END;
$$;

-- 4. REPORTE DE EQUIPOS Y MANTENIMIENTO (antiduplicación + última programación)
CREATE OR REPLACE FUNCTION public.rpc_reporte_equipos(
    p_desde DATE,
    p_hasta DATE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_generado TIMESTAMP := public.bcbm_now_managua();
    v_hoy DATE := public.bcbm_today_managua();
    v_inventario JSONB;
    v_dotacion JSONB;
    v_pendientes JSONB;
    v_historial JSONB;
BEGIN
    IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
        RAISE EXCEPTION 'Selecciona un período válido para mantenimiento.' USING ERRCODE = '22023';
    END IF;

    -- 1. Inventario sin duplicación por múltiples unidades
    SELECT COALESCE(jsonb_agg(row_to_json(i)), '[]'::jsonb)
    INTO v_inventario
    FROM (
        WITH asignadas AS (
            SELECT equipo_id, sum(cantidad)::bigint AS cantidad
            FROM public.dotacion_equipo
            GROUP BY equipo_id
        )
        SELECT e.id,
               e.nombre AS equipo,
               e.categoria,
               CASE e.estado
                   WHEN 'OPERATIVO' THEN 'Operativo'
                   WHEN 'EN_REPARACION' THEN 'En reparación'
                   ELSE 'De baja'
               END AS estado,
               e.cantidad::bigint AS total,
               COALESCE(a.cantidad, 0)::bigint AS asignado,
               CASE WHEN e.estado = 'OPERATIVO'
                   THEN GREATEST(0, e.cantidad - COALESCE(a.cantidad, 0))::bigint
                   ELSE 0::bigint
               END AS disponible
        FROM public.equipo e
        LEFT JOIN asignadas a ON a.equipo_id = e.id
        ORDER BY lower(e.nombre), e.id
    ) i;

    -- 2. Dotación por unidad
    SELECT COALESCE(jsonb_agg(row_to_json(d)), '[]'::jsonb)
    INTO v_dotacion
    FROM (
        SELECT e.nombre AS equipo, u.codigo AS unidad, de.cantidad::bigint AS cantidad
        FROM public.dotacion_equipo de
        JOIN public.equipo e ON e.id = de.equipo_id
        JOIN public.unidad u ON u.id = de.unidad_id
        ORDER BY u.codigo, lower(e.nombre), e.id
    ) d;

    -- 3. Plan y vencidos usando DISTINCT ON (equipo_id) última programación
    SELECT COALESCE(jsonb_agg(row_to_json(p)), '[]'::jsonb)
    INTO v_pendientes
    FROM (
        WITH ultimas AS (
            SELECT DISTINCT ON (equipo_id) *
            FROM public.mantenimiento_equipo
            ORDER BY equipo_id, fecha DESC, id DESC
        )
        SELECT e.nombre AS equipo,
               m.fecha,
               m.proxima_fecha AS proxima,
               m.descripcion,
               u.username AS responsable
        FROM ultimas m
        JOIN public.equipo e ON e.id = m.equipo_id
        JOIN public.usuario u ON u.id = m.registrado_por
        WHERE e.estado <> 'BAJA'
          AND m.proxima_fecha <= p_hasta
          AND (m.proxima_fecha >= p_desde OR m.proxima_fecha < v_hoy)
        ORDER BY m.proxima_fecha ASC, lower(e.nombre)
    ) p;

    -- 4. Historial del período
    SELECT COALESCE(jsonb_agg(row_to_json(h)), '[]'::jsonb)
    INTO v_historial
    FROM (
        SELECT e.nombre AS equipo,
               m.fecha,
               m.proxima_fecha AS proxima,
               m.descripcion,
               u.username AS responsable
        FROM public.mantenimiento_equipo m
        JOIN public.equipo e ON e.id = m.equipo_id
        JOIN public.usuario u ON u.id = m.registrado_por
        WHERE m.fecha BETWEEN p_desde AND p_hasta
        ORDER BY m.fecha DESC, m.id DESC
    ) h;

    RETURN jsonb_build_object(
        'generado', v_generado,
        'hoy', v_hoy,
        'desde', p_desde,
        'hasta', p_hasta,
        'inventario', v_inventario,
        'dotacion', v_dotacion,
        'pendientes', v_pendientes,
        'historial', v_historial
    );
END;
$$;

-- 5. REPORTE DE PARTICIPACIÓN DEL PERSONAL
CREATE OR REPLACE FUNCTION public.rpc_reporte_personal(
    p_desde DATE,
    p_hasta DATE
)
RETURNS TABLE (
    persona TEXT,
    organizacion TEXT,
    emergencias BIGINT,
    otros_servicios BIGINT,
    participaciones BIGINT,
    porcentaje DOUBLE PRECISION
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_desde_ts TIMESTAMP;
    v_hasta_ts TIMESTAMP;
BEGIN
    IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
        RAISE EXCEPTION 'La fecha inicial debe ser anterior o igual a la fecha final.' USING ERRCODE = '22023';
    END IF;
    v_desde_ts := p_desde::timestamp;
    v_hasta_ts := (p_hasta + 1)::timestamp;

    RETURN QUERY
    WITH conteos AS (
        SELECT b.id,
               concat(b.rango, ' ', b.nombre, ' ', b.apellido)::text AS persona,
               concat(COALESCE(b.compania, 'Sin compañía'), ' · Escuadra ', COALESCE(b.escuadra, 'Sin asignar'))::text AS organizacion,
               count(DISTINCT s.id) FILTER (WHERE s.emergencia_id IS NOT NULL)::bigint AS emergencias,
               count(DISTINCT s.id) FILTER (WHERE s.otro_servicio_id IS NOT NULL)::bigint AS otros_servicios,
               count(DISTINCT s.id)::bigint AS participaciones
        FROM public.salida_unidad s
        JOIN public.salida_participante sp ON sp.salida_id = s.id
        JOIN public.bombero b ON b.id = sp.bombero_id
        WHERE s.salida >= v_desde_ts AND s.salida < v_hasta_ts
        GROUP BY b.id, b.rango, b.nombre, b.apellido, b.compania, b.escuadra
    )
    SELECT c.persona,
           c.organizacion,
           c.emergencias,
           c.otros_servicios,
           c.participaciones,
           CASE WHEN sum(c.participaciones) OVER () = 0 THEN 0.0
                ELSE c.participaciones::double precision / sum(c.participaciones) OVER ()
           END AS porcentaje
    FROM conteos c
    ORDER BY c.participaciones DESC, c.persona;
END;
$$;

-- Permisos de ejecución (solo authenticated y service_role)
DO $$
DECLARE
    fn TEXT;
BEGIN
    FOREACH fn IN ARRAY ARRAY[
        'public.rpc_inicio_resumen()',
        'public.rpc_reporte_cabina(DATE, DATE)',
        'public.rpc_reporte_emergencias(DATE, DATE, INT, TEXT, TEXT)',
        'public.rpc_reporte_equipos(DATE, DATE)',
        'public.rpc_reporte_personal(DATE, DATE)'
    ]
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC;', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role;', fn);
    END LOOP;
END $$;

-- <<< FIN: supabase/migrations/202612160004_bcbm_rpc_reportes.sql

-- >>> INICIO: supabase/seed_catalogos_iniciales.sql
-- ==============================================================================
-- BCBM Systems Web — Catálogos operativos iniciales (OPCIONAL para instalación
-- nueva sin datos migrados). NO inserta usuarios, actas ni datos de demostración.
-- ==============================================================================

INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
SELECT v.grupo, v.nombre, TRUE
FROM (VALUES
    -- Rangos institucionales
    ('RANGO', 'Bombero'),
    ('RANGO', 'Cabo segundo'),
    ('RANGO', 'Cabo primero'),
    ('RANGO', 'Sargento segundo'),
    ('RANGO', 'Sargento primero'),
    ('RANGO', 'Subteniente'),
    ('RANGO', 'Teniente'),
    ('RANGO', 'Capitán'),
    ('RANGO', 'Mayor'),
    ('RANGO', 'Comandante'),
    -- Compañías
    ('COMPANIA', 'Compañía Central'),
    ('COMPANIA', 'Compañía Norte'),
    ('COMPANIA', 'Compañía Sur'),
    ('COMPANIA', 'Compañía Oriental'),
    ('COMPANIA', 'Compañía Occidental'),
    -- Categorías de equipo
    ('CATEGORIA_EQUIPO', 'Extinción'),
    ('CATEGORIA_EQUIPO', 'Protección'),
    ('CATEGORIA_EQUIPO', 'Herramientas'),
    ('CATEGORIA_EQUIPO', 'Rescate'),
    ('CATEGORIA_EQUIPO', 'Médico'),
    ('CATEGORIA_EQUIPO', 'Comunicación'),
    ('CATEGORIA_EQUIPO', 'Iluminación'),
    ('CATEGORIA_EQUIPO', 'Energía'),
    -- Tipos de unidad
    ('TIPO_UNIDAD', 'Camión cisterna'),
    ('TIPO_UNIDAD', 'Camión de escalera'),
    ('TIPO_UNIDAD', 'Ambulancia'),
    ('TIPO_UNIDAD', 'Unidad de rescate'),
    ('TIPO_UNIDAD', 'Camión forestal'),
    ('TIPO_UNIDAD', 'Unidad de apoyo'),
    -- Escuadras y departamentos para Otros servicios
    ('DEPARTAMENTO', 'Escuadra A'),
    ('DEPARTAMENTO', 'Escuadra B'),
    ('DEPARTAMENTO', 'Operaciones'),
    ('DEPARTAMENTO', 'Administración'),
    ('DEPARTAMENTO', 'DPC'),
    ('DEPARTAMENTO', 'Prevención'),
    ('DEPARTAMENTO', 'Taller'),
    ('DEPARTAMENTO', 'Logística y apoyo')
) AS v(grupo, nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.opcion_catalogo o
    WHERE o.grupo = v.grupo AND lower(btrim(o.nombre)) = lower(v.nombre)
);

INSERT INTO public.tipo_emergencia (nombre)
SELECT v.nombre
FROM (VALUES
    ('Incendio estructural'),
    ('Incendio forestal'),
    ('Rescate'),
    ('Accidente de tránsito'),
    ('Emergencia médica')
) AS v(nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM public.tipo_emergencia t
    WHERE lower(btrim(t.nombre)) = lower(v.nombre)
);

-- <<< FIN: supabase/seed_catalogos_iniciales.sql

-- >>> INICIO: supabase/migrations/202612160006_bcbm_hardening_advisors.sql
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

-- <<< FIN: supabase/migrations/202612160006_bcbm_hardening_advisors.sql

-- >>> INICIO: supabase/migrations/202612160007_bcbm_service_role_grants.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 007: Privilegios explícitos para service_role
-- Garantiza que el backend (API Routes / Auth Admin) con service_role pueda
-- operar sobre las tablas y secuencias sin depender de default privileges.
-- ==============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- <<< FIN: supabase/migrations/202612160007_bcbm_service_role_grants.sql

-- >>> INICIO: supabase/migrations/202612160008_bcbm_fix_inicio_resumen_dates.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 008: Corregir serialización de fecha en
-- rpc_inicio_resumen (d.dia::date en emergenciasSemana y "proximaFecha" camelCase)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.rpc_inicio_resumen()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_usuario();
    v_hoy DATE := public.bcbm_today_managua();
    v_bombero public.bombero;
    v_emergencias_activas BIGINT;
    v_emergencias_hoy BIGINT;
    v_unidades_total BIGINT;
    v_unidades_disp BIGINT;
    v_personal_activo BIGINT;
    v_personal_disp BIGINT;
    v_piezas_inv BIGINT;
    v_piezas_rep BIGINT;
    v_semana JSONB;
    v_estado_unidades JSONB;
    v_recientes JSONB;
    v_mantenimientos JSONB;
BEGIN
    IF v_actor.rol = 'BOMBERO' THEN
        SELECT * INTO v_bombero FROM public.bombero WHERE id = v_actor.bombero_id;
        RETURN jsonb_build_object(
            'institucional', FALSE,
            'username', v_actor.username,
            'rol', v_actor.rol,
            'nombrePersonal', CASE WHEN v_bombero.id IS NULL THEN v_actor.username ELSE v_bombero.nombre || ' ' || v_bombero.apellido END,
            'rangoPersonal', v_bombero.rango,
            'companiaPersonal', v_bombero.compania,
            'escuadraPersonal', v_bombero.escuadra,
            'estadoPersonal', COALESCE(v_bombero.estado, 'DISPONIBLE'),
            'fechaCorte', v_hoy
        );
    END IF;

    SELECT count(*) INTO v_emergencias_activas FROM public.emergencia WHERE estado <> 'CERRADA';
    SELECT count(*) INTO v_emergencias_hoy FROM public.emergencia
    WHERE fecha_hora >= v_hoy::timestamp AND fecha_hora < (v_hoy + 1)::timestamp;

    SELECT count(*), count(*) FILTER (WHERE estado = 'DISPONIBLE')
    INTO v_unidades_total, v_unidades_disp
    FROM public.unidad;

    SELECT count(*) FILTER (WHERE estado <> 'DE_BAJA'),
           count(*) FILTER (WHERE estado = 'DISPONIBLE')
    INTO v_personal_activo, v_personal_disp
    FROM public.bombero;

    SELECT COALESCE(sum(cantidad) FILTER (WHERE estado <> 'BAJA'), 0),
           COALESCE(sum(cantidad) FILTER (WHERE estado = 'EN_REPARACION'), 0)
    INTO v_piezas_inv, v_piezas_rep
    FROM public.equipo;

    -- Emergencias últimos 7 días (rellenando días con 0, fecha estricta YYYY-MM-DD)
    SELECT COALESCE(jsonb_agg(jsonb_build_object('fecha', d.dia::date, 'cantidad', COALESCE(c.cnt, 0)) ORDER BY d.dia), '[]'::jsonb)
    INTO v_semana
    FROM generate_series(v_hoy - 6, v_hoy, INTERVAL '1 day') AS d(dia)
    LEFT JOIN (
        SELECT fecha_hora::date AS dia, count(*) AS cnt
        FROM public.emergencia
        WHERE fecha_hora >= (v_hoy - 6)::timestamp AND fecha_hora < (v_hoy + 1)::timestamp
        GROUP BY fecha_hora::date
    ) c ON c.dia = d.dia::date;

    -- Distribución de unidades por estado
    SELECT COALESCE(jsonb_agg(jsonb_build_object('estado', estado, 'cantidad', cnt) ORDER BY estado), '[]'::jsonb)
    INTO v_estado_unidades
    FROM (
        SELECT estado, count(*) AS cnt FROM public.unidad GROUP BY estado
    ) u;

    -- Top 3 emergencias recientes
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
    INTO v_recientes
    FROM (
        SELECT e.id,
               COALESCE(e.numero_acta, 'Acta #' || e.id) AS acta,
               COALESCE(t.nombre, 'Sin clasificar') AS tipo,
               COALESCE(NULLIF(e.direccion, ''), 'Sin dirección') AS direccion,
               e.estado,
               e.prioridad,
               e.fecha_hora AS fecha
        FROM public.emergencia e
        LEFT JOIN public.tipo_emergencia t ON t.id = e.tipo_id
        ORDER BY e.fecha_hora DESC, e.id DESC
        LIMIT 3
    ) r;

    -- Top 3 mantenimientos próximos (hoy .. hoy + 30 días, equipos no dados de baja)
    SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb)
    INTO v_mantenimientos
    FROM (
        SELECT me.id,
               eq.nombre AS equipo,
               me.proxima_fecha AS "proximaFecha",
               COALESCE(NULLIF(me.descripcion, ''), 'Mantenimiento programado') AS descripcion
        FROM public.mantenimiento_equipo me
        JOIN public.equipo eq ON eq.id = me.equipo_id
        WHERE eq.estado <> 'BAJA'
          AND me.proxima_fecha BETWEEN v_hoy AND (v_hoy + 30)
        ORDER BY me.proxima_fecha ASC, me.id ASC
        LIMIT 3
    ) m;

    RETURN jsonb_build_object(
        'institucional', TRUE,
        'username', v_actor.username,
        'rol', v_actor.rol,
        'fechaCorte', v_hoy,
        'emergenciasActivas', v_emergencias_activas,
        'emergenciasHoy', v_emergencias_hoy,
        'unidadesTotal', v_unidades_total,
        'unidadesDisponibles', v_unidades_disp,
        'personalActivo', v_personal_activo,
        'personalDisponible', v_personal_disp,
        'piezasInventario', v_piezas_inv,
        'piezasReparacion', v_piezas_rep,
        'emergenciasSemana', v_semana,
        'estadoUnidades', v_estado_unidades,
        'recientes', v_recientes,
        'mantenimientos', v_mantenimientos
    );
END;
$$;

-- <<< FIN: supabase/migrations/202612160008_bcbm_fix_inicio_resumen_dates.sql

-- >>> INICIO: supabase/migrations/202612160009_bcbm_fase1_cabina.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 009: Fase 1 de Cabina
-- 1) Control de guardia / pase de lista (Escuadra A/B): turno_guardia + turno_asistencia
-- 2) Capa de hidrantes para Mapa Operativo: hidrante
-- 3) Políticas RLS, RPCs transaccionales y publicación en Supabase Realtime
-- ==============================================================================

-- 1. TURNO DE GUARDIA ACTIVO
CREATE TABLE IF NOT EXISTS public.turno_guardia (
    id SERIAL PRIMARY KEY,
    fecha DATE NOT NULL DEFAULT public.bcbm_today_managua(),
    escuadra VARCHAR(1) NOT NULL CHECK (escuadra IN ('A', 'B')),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    iniciado_por INT NOT NULL REFERENCES public.usuario(id),
    iniciado_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    cerrado_por INT REFERENCES public.usuario(id),
    cerrado_en TIMESTAMP,
    observaciones TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_turno_guardia_activo
    ON public.turno_guardia (activo) WHERE activo = TRUE;
CREATE INDEX IF NOT EXISTS idx_turno_guardia_fecha
    ON public.turno_guardia (fecha DESC, id DESC);

-- 2. PASE DE LISTA POR TURNO
CREATE TABLE IF NOT EXISTS public.turno_asistencia (
    id SERIAL PRIMARY KEY,
    turno_id INT NOT NULL REFERENCES public.turno_guardia(id) ON DELETE CASCADE,
    bombero_id INT NOT NULL REFERENCES public.bombero(id),
    estado VARCHAR(20) NOT NULL
        CHECK (estado IN ('PRESENTE', 'AUSENTE', 'PERMISO', 'REPOSO', 'VACACIONES', 'FRANCO')),
    observacion VARCHAR(160),
    actualizado_por INT NOT NULL REFERENCES public.usuario(id),
    actualizado_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    UNIQUE (turno_id, bombero_id)
);

CREATE INDEX IF NOT EXISTS idx_turno_asistencia_turno
    ON public.turno_asistencia (turno_id, estado);

-- 3. HIDRANTES OPERATIVOS (MAPA DE CABINA)
CREATE TABLE IF NOT EXISTS public.hidrante (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(30) NOT NULL UNIQUE,
    ubicacion VARCHAR(200) NOT NULL,
    referencia VARCHAR(200),
    estado VARCHAR(20) NOT NULL DEFAULT 'OPERATIVO'
        CHECK (estado IN ('OPERATIVO', 'BAJA_PRESION', 'DANADO', 'FUERA_DE_SERVICIO')),
    latitud DOUBLE PRECISION NOT NULL CHECK (latitud BETWEEN -90 AND 90),
    longitud DOUBLE PRECISION NOT NULL CHECK (longitud BETWEEN -180 AND 180),
    observacion TEXT,
    actualizado_por INT REFERENCES public.usuario(id),
    actualizado_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua()
);

-- 4. RLS Y PRIVILEGIOS MÍNIMOS
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['turno_guardia', 'turno_asistencia', 'hidrante']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', t);
        EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END LOOP;
END $$;

GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

DROP POLICY IF EXISTS turno_guardia_select_policy ON public.turno_guardia;
CREATE POLICY turno_guardia_select_policy ON public.turno_guardia
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS turno_asistencia_select_policy ON public.turno_asistencia;
CREATE POLICY turno_asistencia_select_policy ON public.turno_asistencia
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS hidrante_select_policy ON public.hidrante;
CREATE POLICY hidrante_select_policy ON public.hidrante
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

-- 5. RPCs TRANSACCIONALES DE GUARDIA Y PASE DE LISTA
CREATE OR REPLACE FUNCTION public.rpc_iniciar_turno(
    p_escuadra TEXT,
    p_fecha DATE DEFAULT NULL,
    p_observaciones TEXT DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_escuadra VARCHAR(1) := upper(btrim(COALESCE(p_escuadra, '')));
    v_fecha DATE := COALESCE(p_fecha, public.bcbm_today_managua());
    v_ahora TIMESTAMP := public.bcbm_now_managua();
    v_turno_id INT;
BEGIN
    IF v_escuadra NOT IN ('A', 'B') THEN
        RAISE EXCEPTION 'Selecciona una escuadra válida (A o B).'
            USING ERRCODE = '22023';
    END IF;

    -- Cerrar cualquier turno activo anterior de forma atómica
    UPDATE public.turno_guardia
    SET activo = FALSE,
        cerrado_por = v_actor.id,
        cerrado_en = v_ahora
    WHERE activo = TRUE;

    INSERT INTO public.turno_guardia (fecha, escuadra, activo, iniciado_por, iniciado_en, observaciones)
    VALUES (v_fecha, v_escuadra, TRUE, v_actor.id, v_ahora, NULLIF(btrim(COALESCE(p_observaciones, '')), ''))
    RETURNING id INTO v_turno_id;

    -- Poblar pase de lista inicial: PRESENTE los de la escuadra de turno, FRANCO los demás activos
    INSERT INTO public.turno_asistencia (turno_id, bombero_id, estado, actualizado_por, actualizado_en)
    SELECT
        v_turno_id,
        b.id,
        CASE WHEN b.escuadra = v_escuadra THEN 'PRESENTE' ELSE 'FRANCO' END,
        v_actor.id,
        v_ahora
    FROM public.bombero b
    WHERE b.estado <> 'DE_BAJA';

    RETURN v_turno_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_actualizar_asistencia(
    p_turno_id INT,
    p_bombero_id INT,
    p_estado TEXT,
    p_observacion TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_estado VARCHAR(20) := upper(btrim(COALESCE(p_estado, '')));
    v_activo BOOLEAN;
    v_b_estado VARCHAR(20);
BEGIN
    IF v_estado NOT IN ('PRESENTE', 'AUSENTE', 'PERMISO', 'REPOSO', 'VACACIONES', 'FRANCO') THEN
        RAISE EXCEPTION 'Estado de asistencia inválido.'
            USING ERRCODE = '22023';
    END IF;

    SELECT activo INTO v_activo FROM public.turno_guardia WHERE id = p_turno_id FOR UPDATE;
    IF NOT FOUND OR NOT v_activo THEN
        RAISE EXCEPTION 'El turno seleccionado no está activo.'
            USING ERRCODE = '22023';
    END IF;

    SELECT estado INTO v_b_estado FROM public.bombero WHERE id = p_bombero_id;
    IF NOT FOUND OR v_b_estado = 'DE_BAJA' THEN
        RAISE EXCEPTION 'El bombero no está activo en el registro.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.turno_asistencia (turno_id, bombero_id, estado, observacion, actualizado_por, actualizado_en)
    VALUES (
        p_turno_id,
        p_bombero_id,
        v_estado,
        NULLIF(left(btrim(COALESCE(p_observacion, '')), 160), ''),
        v_actor.id,
        public.bcbm_now_managua()
    )
    ON CONFLICT (turno_id, bombero_id) DO UPDATE
    SET estado = EXCLUDED.estado,
        observacion = EXCLUDED.observacion,
        actualizado_por = EXCLUDED.actualizado_por,
        actualizado_en = EXCLUDED.actualizado_en;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cerrar_turno(
    p_turno_id INT,
    p_observaciones TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
BEGIN
    UPDATE public.turno_guardia
    SET activo = FALSE,
        cerrado_por = v_actor.id,
        cerrado_en = public.bcbm_now_managua(),
        observaciones = COALESCE(NULLIF(btrim(COALESCE(p_observaciones, '')), ''), observaciones)
    WHERE id = p_turno_id AND activo = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El turno ya fue cerrado o no existe.'
            USING ERRCODE = '22023';
    END IF;
END;
$$;

-- 6. RPCs TRANSACCIONALES DE HIDRANTES
CREATE OR REPLACE FUNCTION public.rpc_guardar_hidrante(
    p_id INT,
    p_codigo TEXT,
    p_ubicacion TEXT,
    p_referencia TEXT,
    p_estado TEXT,
    p_latitud DOUBLE PRECISION,
    p_longitud DOUBLE PRECISION,
    p_observacion TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_codigo VARCHAR(30) := upper(btrim(COALESCE(p_codigo, '')));
    v_ubicacion VARCHAR(200) := btrim(COALESCE(p_ubicacion, ''));
    v_estado VARCHAR(20) := upper(btrim(COALESCE(p_estado, 'OPERATIVO')));
    v_id INT;
BEGIN
    IF length(v_codigo) = 0 THEN
        RAISE EXCEPTION 'Escribe el código del hidrante (ej. H-001).' USING ERRCODE = '22023';
    END IF;
    IF length(v_ubicacion) = 0 THEN
        RAISE EXCEPTION 'Escribe la ubicación del hidrante.' USING ERRCODE = '22023';
    END IF;
    IF v_estado NOT IN ('OPERATIVO', 'BAJA_PRESION', 'DANADO', 'FUERA_DE_SERVICIO') THEN
        RAISE EXCEPTION 'Estado de hidrante inválido.' USING ERRCODE = '22023';
    END IF;
    IF p_latitud IS NULL OR p_longitud IS NULL OR p_latitud < -90 OR p_latitud > 90 OR p_longitud < -180 OR p_longitud > 180 THEN
        RAISE EXCEPTION 'Selecciona una ubicación válida en el mapa.' USING ERRCODE = '22023';
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.hidrante (codigo, ubicacion, referencia, estado, latitud, longitud, observacion, actualizado_por, actualizado_en)
        VALUES (
            v_codigo,
            v_ubicacion,
            NULLIF(btrim(COALESCE(p_referencia, '')), ''),
            v_estado,
            p_latitud,
            p_longitud,
            NULLIF(btrim(COALESCE(p_observacion, '')), ''),
            v_actor.id,
            public.bcbm_now_managua()
        )
        RETURNING id INTO v_id;
    ELSE
        UPDATE public.hidrante
        SET codigo = v_codigo,
            ubicacion = v_ubicacion,
            referencia = NULLIF(btrim(COALESCE(p_referencia, '')), ''),
            estado = v_estado,
            latitud = p_latitud,
            longitud = p_longitud,
            observacion = NULLIF(btrim(COALESCE(p_observacion, '')), ''),
            actualizado_por = v_actor.id,
            actualizado_en = public.bcbm_now_managua()
        WHERE id = p_id
        RETURNING id INTO v_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'El hidrante seleccionado no existe.' USING ERRCODE = '22023';
        END IF;
    END IF;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_eliminar_hidrante(p_id INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
BEGIN
    DELETE FROM public.hidrante WHERE id = p_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El hidrante ya fue eliminado o no existe.' USING ERRCODE = '22023';
    END IF;
END;
$$;

-- Revocar PUBLIC y otorgar EXECUTE solo a authenticated y service_role
DO $$
DECLARE
    fn TEXT;
BEGIN
    FOREACH fn IN ARRAY ARRAY[
        'public.rpc_iniciar_turno(TEXT, DATE, TEXT)',
        'public.rpc_actualizar_asistencia(INT, INT, TEXT, TEXT)',
        'public.rpc_cerrar_turno(INT, TEXT)',
        'public.rpc_guardar_hidrante(INT, TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT)',
        'public.rpc_eliminar_hidrante(INT)'
    ]
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC;', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role;', fn);
    END LOOP;
END $$;

-- 7. HABILITAR SUPABASE REALTIME EN TABLAS OPERATIVAS DE CABINA
DO $$
DECLARE
    t TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH t IN ARRAY ARRAY[
            'emergencia', 'salida_unidad', 'unidad', 'bombero',
            'turno_guardia', 'turno_asistencia', 'hidrante'
        ]
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = t
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
            END IF;
        END LOOP;
    END IF;
END $$;

-- <<< FIN: supabase/migrations/202612160009_bcbm_fase1_cabina.sql

-- >>> INICIO: supabase/migrations/202612160010_bcbm_fase2_institucional.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 010: Fase 2 (Operación diaria y respaldo institucional)
-- #7  Campos técnicos/legales del Acta Oficial Individual en public.emergencia
-- #8  Evidencias adjuntas (Storage privado bcbm-evidencias + public.evidencia_adjunto)
-- #9  Relevo de turno (public.relevo_turno) y Libro de Novedades (public.libro_novedad)
-- #10 Bitácora de flota: combustible, kilometraje, fallas y checklist (public.bitacora_unidad)
-- #11 Auditoría inmutable automática (public.audit_log + triggers en tablas críticas)
-- ==============================================================================

-- #7 CAMPOS TÉCNICOS / LEGALES DEL ACTA OFICIAL EN public.emergencia
ALTER TABLE public.emergencia
    ADD COLUMN IF NOT EXISTS afectado_nombre VARCHAR(140),
    ADD COLUMN IF NOT EXISTS afectado_cedula VARCHAR(30),
    ADD COLUMN IF NOT EXISTS personas_atendidas INT NOT NULL DEFAULT 0 CHECK (personas_atendidas >= 0),
    ADD COLUMN IF NOT EXISTS personas_lesionadas INT NOT NULL DEFAULT 0 CHECK (personas_lesionadas >= 0),
    ADD COLUMN IF NOT EXISTS personas_evacuadas INT NOT NULL DEFAULT 0 CHECK (personas_evacuadas >= 0),
    ADD COLUMN IF NOT EXISTS personas_fallecidas INT NOT NULL DEFAULT 0 CHECK (personas_fallecidas >= 0),
    ADD COLUMN IF NOT EXISTS hospital_codigo VARCHAR(10),
    ADD COLUMN IF NOT EXISTS hospital_detalle VARCHAR(140),
    ADD COLUMN IF NOT EXISTS causa_probable VARCHAR(200),
    ADD COLUMN IF NOT EXISTS danos_estimados TEXT,
    ADD COLUMN IF NOT EXISTS instituciones_apoyo TEXT,
    ADD COLUMN IF NOT EXISTS jefe_turno_nombre VARCHAR(120);

-- #8 EVIDENCIAS ADJUNTAS (EMERGENCIAS Y MANTENIMIENTO)
CREATE TABLE IF NOT EXISTS public.evidencia_adjunto (
    id SERIAL PRIMARY KEY,
    entidad VARCHAR(20) NOT NULL CHECK (entidad IN ('EMERGENCIA', 'MANTENIMIENTO')),
    entidad_id INT NOT NULL CHECK (entidad_id > 0),
    nombre_archivo VARCHAR(180) NOT NULL,
    storage_path TEXT NOT NULL UNIQUE,
    mime_type VARCHAR(80) NOT NULL,
    tamano_bytes INT NOT NULL CHECK (tamano_bytes > 0),
    descripcion VARCHAR(200),
    subido_por INT NOT NULL REFERENCES public.usuario(id),
    subido_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua()
);

CREATE INDEX IF NOT EXISTS idx_evidencia_entidad
    ON public.evidencia_adjunto (entidad, entidad_id, subido_en DESC);

-- Bucket privado de Supabase Storage para evidencias (10 MB max, imágenes y PDF)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'bcbm-evidencias',
    'bcbm-evidencias',
    FALSE,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- #9 RELEVO DE TURNO Y LIBRO DE NOVEDADES
CREATE TABLE IF NOT EXISTS public.relevo_turno (
    id SERIAL PRIMARY KEY,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    escuadra_saliente VARCHAR(1) NOT NULL CHECK (escuadra_saliente IN ('A', 'B')),
    escuadra_entrante VARCHAR(1) NOT NULL CHECK (escuadra_entrante IN ('A', 'B')),
    entrega_nombre VARCHAR(120) NOT NULL,
    recibe_nombre VARCHAR(120) NOT NULL,
    actas_abiertas INT NOT NULL DEFAULT 0 CHECK (actas_abiertas >= 0),
    unidades_operativas INT NOT NULL DEFAULT 0 CHECK (unidades_operativas >= 0),
    checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    novedades TEXT,
    registrado_por INT NOT NULL REFERENCES public.usuario(id)
);

CREATE INDEX IF NOT EXISTS idx_relevo_turno_fecha
    ON public.relevo_turno (fecha_hora DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.libro_novedad (
    id SERIAL PRIMARY KEY,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    categoria VARCHAR(30) NOT NULL
        CHECK (categoria IN ('LLAMADA_INFORMATIVA', 'FALSA_LLAMADA', 'PRUEBA_RADIO', 'HIDRANTE', 'NOVEDAD_ESTACION', 'OTRO')),
    prioridad VARCHAR(12) NOT NULL DEFAULT 'NORMAL'
        CHECK (prioridad IN ('NORMAL', 'IMPORTANTE', 'URGENTE')),
    resumen VARCHAR(160) NOT NULL,
    detalle TEXT,
    escuadra VARCHAR(1) CHECK (escuadra IS NULL OR escuadra IN ('A', 'B')),
    registrado_por INT NOT NULL REFERENCES public.usuario(id)
);

CREATE INDEX IF NOT EXISTS idx_libro_novedad_fecha
    ON public.libro_novedad (fecha_hora DESC, id DESC);

-- #10 BITÁCORA DE FLOTA (COMBUSTIBLE, KILOMETRAJE, FALLAS Y CHECKLIST PRE-OPERATIVO)
CREATE TABLE IF NOT EXISTS public.bitacora_unidad (
    id SERIAL PRIMARY KEY,
    unidad_id INT NOT NULL REFERENCES public.unidad(id) ON DELETE CASCADE,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    tipo VARCHAR(25) NOT NULL
        CHECK (tipo IN ('COMBUSTIBLE', 'MANTENIMIENTO', 'FALLA_MECANICA', 'CHECKLIST_DIARIO')),
    kilometraje NUMERIC(10,1) CHECK (kilometraje IS NULL OR kilometraje >= 0),
    horas_bomba NUMERIC(10,1) CHECK (horas_bomba IS NULL OR horas_bomba >= 0),
    litros_combustible NUMERIC(8,2) CHECK (litros_combustible IS NULL OR litros_combustible >= 0),
    costo_cordobas NUMERIC(12,2) CHECK (costo_cordobas IS NULL OR costo_cordobas >= 0),
    nivel_agua_pct INT CHECK (nivel_agua_pct IS NULL OR nivel_agua_pct BETWEEN 0 AND 100),
    nivel_combustible_pct INT CHECK (nivel_combustible_pct IS NULL OR nivel_combustible_pct BETWEEN 0 AND 100),
    checklist_json JSONB,
    descripcion TEXT NOT NULL,
    proximo_servicio_fecha DATE,
    proximo_servicio_km NUMERIC(10,1) CHECK (proximo_servicio_km IS NULL OR proximo_servicio_km >= 0),
    registrado_por INT NOT NULL REFERENCES public.usuario(id)
);

CREATE INDEX IF NOT EXISTS idx_bitacora_unidad_lookup
    ON public.bitacora_unidad (unidad_id, fecha_hora DESC, id DESC);

-- #11 AUDITORÍA INMUTABLE (APPEND-ONLY)
CREATE TABLE IF NOT EXISTS public.audit_log (
    id BIGSERIAL PRIMARY KEY,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    tabla VARCHAR(50) NOT NULL,
    accion VARCHAR(10) NOT NULL CHECK (accion IN ('INSERT', 'UPDATE', 'DELETE')),
    registro_id TEXT,
    actor_usuario_id INT,
    actor_username VARCHAR(50),
    actor_rol VARCHAR(20),
    datos_anteriores JSONB,
    datos_nuevos JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_log_fecha
    ON public.audit_log (fecha_hora DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_tabla
    ON public.audit_log (tabla, fecha_hora DESC);

-- RLS Y PRIVILEGIOS MÍNIMOS
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'evidencia_adjunto', 'relevo_turno', 'libro_novedad', 'bitacora_unidad', 'audit_log'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', t);
        EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END LOOP;
END $$;

GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

DROP POLICY IF EXISTS evidencia_select_policy ON public.evidencia_adjunto;
CREATE POLICY evidencia_select_policy ON public.evidencia_adjunto
    FOR SELECT TO authenticated
    USING (
        (entidad = 'EMERGENCIA' AND public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'))
        OR (entidad = 'MANTENIMIENTO' AND public.bcbm_rol_actual() IS NOT NULL)
    );

DROP POLICY IF EXISTS relevo_turno_select_policy ON public.relevo_turno;
CREATE POLICY relevo_turno_select_policy ON public.relevo_turno
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS libro_novedad_select_policy ON public.libro_novedad;
CREATE POLICY libro_novedad_select_policy ON public.libro_novedad
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR'));

DROP POLICY IF EXISTS bitacora_unidad_select_policy ON public.bitacora_unidad;
CREATE POLICY bitacora_unidad_select_policy ON public.bitacora_unidad
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() IS NOT NULL);

DROP POLICY IF EXISTS audit_log_select_policy ON public.audit_log;
CREATE POLICY audit_log_select_policy ON public.audit_log
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() = 'ADMIN');

-- ==============================================================================
-- RPCs TRANSACCIONALES DE FASE 2
-- ==============================================================================

-- #7 Guardar datos técnicos/legales del Acta Oficial Individual
CREATE OR REPLACE FUNCTION public.rpc_guardar_datos_acta(
    p_emergencia_id INT,
    p_afectado_nombre TEXT,
    p_afectado_cedula TEXT,
    p_personas_atendidas INT,
    p_personas_lesionadas INT,
    p_personas_evacuadas INT,
    p_personas_fallecidas INT,
    p_hospital_codigo TEXT,
    p_hospital_detalle TEXT,
    p_causa_probable TEXT,
    p_danos_estimados TEXT,
    p_instituciones_apoyo TEXT,
    p_jefe_turno_nombre TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
BEGIN
    IF COALESCE(p_personas_atendidas, 0) < 0
       OR COALESCE(p_personas_lesionadas, 0) < 0
       OR COALESCE(p_personas_evacuadas, 0) < 0
       OR COALESCE(p_personas_fallecidas, 0) < 0 THEN
        RAISE EXCEPTION 'Los conteos de personas no pueden ser negativos.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.emergencia
    SET afectado_nombre = NULLIF(left(btrim(COALESCE(p_afectado_nombre, '')), 140), ''),
        afectado_cedula = NULLIF(left(btrim(COALESCE(p_afectado_cedula, '')), 30), ''),
        personas_atendidas = COALESCE(p_personas_atendidas, 0),
        personas_lesionadas = COALESCE(p_personas_lesionadas, 0),
        personas_evacuadas = COALESCE(p_personas_evacuadas, 0),
        personas_fallecidas = COALESCE(p_personas_fallecidas, 0),
        hospital_codigo = NULLIF(upper(left(btrim(COALESCE(p_hospital_codigo, '')), 10)), ''),
        hospital_detalle = NULLIF(left(btrim(COALESCE(p_hospital_detalle, '')), 140), ''),
        causa_probable = NULLIF(left(btrim(COALESCE(p_causa_probable, '')), 200), ''),
        danos_estimados = NULLIF(btrim(COALESCE(p_danos_estimados, '')), ''),
        instituciones_apoyo = NULLIF(btrim(COALESCE(p_instituciones_apoyo, '')), ''),
        jefe_turno_nombre = NULLIF(left(btrim(COALESCE(p_jefe_turno_nombre, '')), 120), '')
    WHERE id = p_emergencia_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El acta seleccionada no existe.'
            USING ERRCODE = '22023';
    END IF;
END;
$$;

-- #8 Registrar y eliminar metadatos de evidencias
CREATE OR REPLACE FUNCTION public.rpc_registrar_evidencia(
    p_entidad TEXT,
    p_entidad_id INT,
    p_nombre_archivo TEXT,
    p_storage_path TEXT,
    p_mime_type TEXT,
    p_tamano_bytes INT,
    p_descripcion TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario;
    v_entidad VARCHAR(20) := upper(btrim(COALESCE(p_entidad, '')));
    v_id INT;
BEGIN
    IF v_entidad = 'EMERGENCIA' THEN
        v_actor := public.bcbm_exigir_cabina();
        IF NOT EXISTS (SELECT 1 FROM public.emergencia WHERE id = p_entidad_id) THEN
            RAISE EXCEPTION 'La emergencia indicada no existe.' USING ERRCODE = '22023';
        END IF;
    ELSIF v_entidad = 'MANTENIMIENTO' THEN
        v_actor := public.bcbm_exigir_admin();
        IF NOT EXISTS (SELECT 1 FROM public.mantenimiento_equipo WHERE id = p_entidad_id) THEN
            RAISE EXCEPTION 'El mantenimiento indicado no existe.' USING ERRCODE = '22023';
        END IF;
    ELSE
        RAISE EXCEPTION 'Tipo de entidad de evidencia inválido.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.evidencia_adjunto (
        entidad, entidad_id, nombre_archivo, storage_path, mime_type, tamano_bytes, descripcion, subido_por, subido_en
    )
    VALUES (
        v_entidad,
        p_entidad_id,
        left(btrim(COALESCE(p_nombre_archivo, 'archivo')), 180),
        btrim(p_storage_path),
        left(btrim(COALESCE(p_mime_type, 'application/octet-stream')), 80),
        p_tamano_bytes,
        NULLIF(left(btrim(COALESCE(p_descripcion, '')), 200), ''),
        v_actor.id,
        public.bcbm_now_managua()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_eliminar_evidencia(p_id INT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario;
    v_row public.evidencia_adjunto;
BEGIN
    SELECT * INTO v_row FROM public.evidencia_adjunto WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La evidencia ya fue eliminada o no existe.' USING ERRCODE = '22023';
    END IF;

    IF v_row.entidad = 'EMERGENCIA' THEN
        v_actor := public.bcbm_exigir_cabina();
    ELSE
        v_actor := public.bcbm_exigir_admin();
    END IF;

    DELETE FROM public.evidencia_adjunto WHERE id = p_id;
    RETURN v_row.storage_path;
END;
$$;

-- #9 Registrar Relevo de Turno y Libro de Novedades
CREATE OR REPLACE FUNCTION public.rpc_registrar_relevo(
    p_escuadra_saliente TEXT,
    p_escuadra_entrante TEXT,
    p_entrega_nombre TEXT,
    p_recibe_nombre TEXT,
    p_checklist_json JSONB,
    p_novedades TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_sal VARCHAR(1) := upper(btrim(COALESCE(p_escuadra_saliente, '')));
    v_ent VARCHAR(1) := upper(btrim(COALESCE(p_escuadra_entrante, '')));
    v_entrega VARCHAR(120) := left(btrim(COALESCE(p_entrega_nombre, '')), 120);
    v_recibe VARCHAR(120) := left(btrim(COALESCE(p_recibe_nombre, '')), 120);
    v_actas INT;
    v_unidades INT;
    v_id INT;
BEGIN
    IF v_sal NOT IN ('A', 'B') OR v_ent NOT IN ('A', 'B') THEN
        RAISE EXCEPTION 'Selecciona escuadra saliente y entrante válidas (A o B).' USING ERRCODE = '22023';
    END IF;
    IF length(v_entrega) = 0 OR length(v_recibe) = 0 THEN
        RAISE EXCEPTION 'Indica el nombre de quien entrega y quien recibe el turno.' USING ERRCODE = '22023';
    END IF;

    SELECT count(*)::int INTO v_actas FROM public.emergencia WHERE estado <> 'CERRADA';
    SELECT count(*)::int INTO v_unidades FROM public.unidad WHERE estado = 'DISPONIBLE';

    INSERT INTO public.relevo_turno (
        fecha_hora, escuadra_saliente, escuadra_entrante, entrega_nombre, recibe_nombre,
        actas_abiertas, unidades_operativas, checklist_json, novedades, registrado_por
    )
    VALUES (
        public.bcbm_now_managua(), v_sal, v_ent, v_entrega, v_recibe,
        v_actas, v_unidades, COALESCE(p_checklist_json, '[]'::jsonb),
        NULLIF(btrim(COALESCE(p_novedades, '')), ''), v_actor.id
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_registrar_novedad(
    p_categoria TEXT,
    p_prioridad TEXT,
    p_resumen TEXT,
    p_detalle TEXT,
    p_escuadra TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_cat VARCHAR(30) := upper(btrim(COALESCE(p_categoria, '')));
    v_prio VARCHAR(12) := upper(btrim(COALESCE(p_prioridad, 'NORMAL')));
    v_res VARCHAR(160) := left(btrim(COALESCE(p_resumen, '')), 160);
    v_esc VARCHAR(1) := NULLIF(upper(btrim(COALESCE(p_escuadra, ''))), '');
    v_id INT;
BEGIN
    IF v_cat NOT IN ('LLAMADA_INFORMATIVA', 'FALSA_LLAMADA', 'PRUEBA_RADIO', 'HIDRANTE', 'NOVEDAD_ESTACION', 'OTRO') THEN
        RAISE EXCEPTION 'Categoría de novedad inválida.' USING ERRCODE = '22023';
    END IF;
    IF v_prio NOT IN ('NORMAL', 'IMPORTANTE', 'URGENTE') THEN
        RAISE EXCEPTION 'Prioridad de novedad inválida.' USING ERRCODE = '22023';
    END IF;
    IF length(v_res) = 0 THEN
        RAISE EXCEPTION 'Escribe un resumen de la novedad.' USING ERRCODE = '22023';
    END IF;
    IF v_esc IS NOT NULL AND v_esc NOT IN ('A', 'B') THEN
        RAISE EXCEPTION 'La escuadra debe ser A o B.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.libro_novedad (
        fecha_hora, categoria, prioridad, resumen, detalle, escuadra, registrado_por
    )
    VALUES (
        public.bcbm_now_managua(), v_cat, v_prio, v_res,
        NULLIF(btrim(COALESCE(p_detalle, '')), ''), v_esc, v_actor.id
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

-- #10 Registrar evento en Bitácora de Unidad (combustible, mantenimiento, falla o checklist pre-operativo)
CREATE OR REPLACE FUNCTION public.rpc_registrar_bitacora_unidad(
    p_unidad_id INT,
    p_tipo TEXT,
    p_kilometraje NUMERIC,
    p_horas_bomba NUMERIC,
    p_litros_combustible NUMERIC,
    p_costo_cordobas NUMERIC,
    p_nivel_agua_pct INT,
    p_nivel_combustible_pct INT,
    p_checklist_json JSONB,
    p_descripcion TEXT,
    p_proximo_servicio_fecha DATE,
    p_proximo_servicio_km NUMERIC
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_cabina();
    v_tipo VARCHAR(25) := upper(btrim(COALESCE(p_tipo, '')));
    v_desc TEXT := btrim(COALESCE(p_descripcion, ''));
    v_id INT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.unidad WHERE id = p_unidad_id) THEN
        RAISE EXCEPTION 'La unidad seleccionada no existe.' USING ERRCODE = '22023';
    END IF;
    IF v_tipo NOT IN ('COMBUSTIBLE', 'MANTENIMIENTO', 'FALLA_MECANICA', 'CHECKLIST_DIARIO') THEN
        RAISE EXCEPTION 'Tipo de registro de unidad inválido.' USING ERRCODE = '22023';
    END IF;
    IF length(v_desc) = 0 THEN
        RAISE EXCEPTION 'Describe el registro o resultado de la inspección.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.bitacora_unidad (
        unidad_id, fecha_hora, tipo, kilometraje, horas_bomba,
        litros_combustible, costo_cordobas, nivel_agua_pct, nivel_combustible_pct,
        checklist_json, descripcion, proximo_servicio_fecha, proximo_servicio_km, registrado_por
    )
    VALUES (
        p_unidad_id, public.bcbm_now_managua(), v_tipo,
        p_kilometraje, p_horas_bomba, p_litros_combustible, p_costo_cordobas,
        p_nivel_agua_pct, p_nivel_combustible_pct, p_checklist_json,
        v_desc, p_proximo_servicio_fecha, p_proximo_servicio_km, v_actor.id
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

-- Revocar PUBLIC y otorgar EXECUTE a authenticated y service_role
DO $$
DECLARE
    fn TEXT;
BEGIN
    FOREACH fn IN ARRAY ARRAY[
        'public.rpc_guardar_datos_acta(INT, TEXT, TEXT, INT, INT, INT, INT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)',
        'public.rpc_registrar_evidencia(TEXT, INT, TEXT, TEXT, TEXT, INT, TEXT)',
        'public.rpc_eliminar_evidencia(INT)',
        'public.rpc_registrar_relevo(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT)',
        'public.rpc_registrar_novedad(TEXT, TEXT, TEXT, TEXT, TEXT)',
        'public.rpc_registrar_bitacora_unidad(INT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INT, INT, JSONB, TEXT, DATE, NUMERIC)'
    ]
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC;', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role;', fn);
    END LOOP;
END $$;

-- ==============================================================================
-- #11 TRIGGER DE AUDITORÍA INMUTABLE AUTOMÁTICA EN TABLAS CRÍTICAS
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.bcbm_audit_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario;
    v_old JSONB := NULL;
    v_new JSONB := NULL;
    v_reg_id TEXT := NULL;
BEGIN
    BEGIN
        v_actor := public.bcbm_usuario_actual();
    EXCEPTION WHEN OTHERS THEN
        v_actor := NULL;
    END;

    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_old := to_jsonb(OLD) - 'password_hash';
        v_reg_id := COALESCE(v_old->>'id', v_reg_id);
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_new := to_jsonb(NEW) - 'password_hash';
        v_reg_id := COALESCE(v_new->>'id', v_reg_id);
    END IF;

    INSERT INTO public.audit_log (
        fecha_hora, tabla, accion, registro_id,
        actor_usuario_id, actor_username, actor_rol,
        datos_anteriores, datos_nuevos
    )
    VALUES (
        public.bcbm_now_managua(),
        TG_TABLE_NAME,
        TG_OP,
        v_reg_id,
        v_actor.id,
        COALESCE(v_actor.username, current_user),
        v_actor.rol,
        v_old,
        v_new
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bcbm_audit_trigger() FROM PUBLIC;

DO $$
DECLARE
    t TEXT;
    trg TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'emergencia', 'salida_unidad', 'unidad', 'bombero', 'usuario',
        'equipo', 'mantenimiento_equipo', 'turno_guardia', 'hidrante',
        'relevo_turno', 'libro_novedad', 'bitacora_unidad', 'evidencia_adjunto'
    ]
    LOOP
        trg := format('trg_audit_%s', t);
        EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I;', trg, t);
        EXECUTE format(
            'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.bcbm_audit_trigger();',
            trg, t
        );
    END LOOP;
END $$;

-- Publicar libro_novedad y relevo_turno en Supabase Realtime
DO $$
DECLARE
    t TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH t IN ARRAY ARRAY['libro_novedad', 'relevo_turno', 'bitacora_unidad']
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = t
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
            END IF;
        END LOOP;
    END IF;
END $$;

-- <<< FIN: supabase/migrations/202612160010_bcbm_fase2_institucional.sql

-- >>> INICIO: supabase/migrations/202612160011_bcbm_fase3_notificaciones.sql
-- ==============================================================================
-- BCBM Systems Web — Migración 011: Fase 3 (Notificaciones operativas rápidas)
-- Configuración segura de Telegram/WhatsApp y bitácora de entregas.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.notificacion_config (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    telegram_activo BOOLEAN NOT NULL DEFAULT FALSE,
    telegram_bot_token TEXT,
    telegram_chat_id VARCHAR(80),
    notificar_nueva_emergencia BOOLEAN NOT NULL DEFAULT TRUE,
    solo_alta_critica BOOLEAN NOT NULL DEFAULT TRUE,
    notificar_despacho BOOLEAN NOT NULL DEFAULT TRUE,
    whatsapp_numero_grupo VARCHAR(30),
    actualizado_por INT REFERENCES public.usuario(id),
    actualizado_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua()
);

INSERT INTO public.notificacion_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.notificacion_log (
    id SERIAL PRIMARY KEY,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    canal VARCHAR(20) NOT NULL CHECK (canal IN ('TELEGRAM', 'WHATSAPP', 'NAVEGADOR')),
    evento VARCHAR(40) NOT NULL,
    destinatario VARCHAR(120),
    resumen VARCHAR(200) NOT NULL,
    estado VARCHAR(20) NOT NULL CHECK (estado IN ('ENVIADO', 'ERROR', 'OMITIDO')),
    detalle_error TEXT,
    registrado_por INT REFERENCES public.usuario(id)
);

CREATE INDEX IF NOT EXISTS idx_notificacion_log_fecha
    ON public.notificacion_log (fecha_hora DESC, id DESC);

-- RLS y privilegios mínimos
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['notificacion_config', 'notificacion_log']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', t);
        EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END LOOP;
END $$;

GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- notificacion_config contiene el token del bot: SOLO service_role/backend (0 acceso directo desde navegador)
DROP POLICY IF EXISTS notificacion_config_select_policy ON public.notificacion_config;
CREATE POLICY notificacion_config_select_policy ON public.notificacion_config
    FOR SELECT TO authenticated
    USING (FALSE);

DROP POLICY IF EXISTS notificacion_log_select_policy ON public.notificacion_log;
CREATE POLICY notificacion_log_select_policy ON public.notificacion_log
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() = 'ADMIN');

CREATE OR REPLACE FUNCTION public.rpc_guardar_notificacion_config(
    p_telegram_activo BOOLEAN,
    p_telegram_bot_token TEXT,
    p_telegram_chat_id TEXT,
    p_notificar_nueva_emergencia BOOLEAN,
    p_solo_alta_critica BOOLEAN,
    p_notificar_despacho BOOLEAN,
    p_whatsapp_numero_grupo TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_token_clean TEXT := NULLIF(btrim(COALESCE(p_telegram_bot_token, '')), '');
BEGIN
    UPDATE public.notificacion_config
    SET telegram_activo = COALESCE(p_telegram_activo, FALSE),
        telegram_bot_token = COALESCE(v_token_clean, telegram_bot_token),
        telegram_chat_id = NULLIF(left(btrim(COALESCE(p_telegram_chat_id, '')), 80), ''),
        notificar_nueva_emergencia = COALESCE(p_notificar_nueva_emergencia, TRUE),
        solo_alta_critica = COALESCE(p_solo_alta_critica, TRUE),
        notificar_despacho = COALESCE(p_notificar_despacho, TRUE),
        whatsapp_numero_grupo = NULLIF(left(btrim(COALESCE(p_whatsapp_numero_grupo, '')), 30), ''),
        actualizado_por = v_actor.id,
        actualizado_en = public.bcbm_now_managua()
    WHERE id = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_guardar_notificacion_config(BOOLEAN, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_guardar_notificacion_config(BOOLEAN, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) TO authenticated, service_role;

-- <<< FIN: supabase/migrations/202612160011_bcbm_fase3_notificaciones.sql


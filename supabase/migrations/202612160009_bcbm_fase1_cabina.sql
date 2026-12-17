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

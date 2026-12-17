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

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

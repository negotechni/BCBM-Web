-- Migración: Modelo híbrido de rol JEFE_UNIDAD + vista móvil "Mi salida activa"
-- Permite que:
--  1) Exista el rol fijo JEFE_UNIDAD (vinculado a ficha de personal).
--  2) Quien vaya asignado como Jefe de unidad en una salida (aunque su rol sea BOMBERO),
--     o cualquier integrante de tripulación de ambulancia (M-18, M-19, M-20), o un JEFE_UNIDAD
--     asignado a esa salida, pueda:
--     - Marcar la hora oficial de llegada al lugar (Cabina siempre conserva el mismo control).
--     - Cambiar la situación por radio (estado_operativo + nota).
--     - Llenar el Acta Oficial y capturar firmas táctiles mientras el acta no esté cerrada.
--     - Subir fotos de evidencia desde el celular (también permitido a toda la tripulación de la salida).
--  3) Aislamiento estricto por RLS: el personal de campo SOLO ve las emergencias y salidas
--     en las que participa. Cabina (ADMIN / DESPACHADOR) conserva el cierre oficial de actas.

-- 1. Restricciones de rol en public.usuario
ALTER TABLE public.usuario DROP CONSTRAINT IF EXISTS usuario_rol_check;
ALTER TABLE public.usuario
  ADD CONSTRAINT usuario_rol_check
  CHECK (rol::text = ANY (ARRAY['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO']::text[]));

ALTER TABLE public.usuario DROP CONSTRAINT IF EXISTS ck_usuario_bombero_rol;
ALTER TABLE public.usuario
  ADD CONSTRAINT ck_usuario_bombero_rol
  CHECK (rol::text NOT IN ('BOMBERO', 'JEFE_UNIDAD') OR bombero_id IS NOT NULL);

-- 2. Actualizar rpc_guardar_usuario_perfil para soportar JEFE_UNIDAD
CREATE OR REPLACE FUNCTION public.rpc_guardar_usuario_perfil(
  p_id integer,
  p_username text,
  p_rol text,
  p_bombero_id integer,
  p_activo boolean,
  p_auth_user_id uuid DEFAULT NULL::uuid,
  p_email text DEFAULT NULL::text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    IF p_rol NOT IN ('ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO') THEN
        RAISE EXCEPTION 'Rol inválido.' USING ERRCODE = '22023';
    END IF;
    IF p_rol IN ('BOMBERO', 'JEFE_UNIDAD') AND p_bombero_id IS NULL THEN
        RAISE EXCEPTION 'Los roles Bombero y Jefe de unidad requieren una ficha de personal asociada.' USING ERRCODE = '22023';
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
$function$;

-- 3. Helpers de autorización híbrida de campo
CREATE OR REPLACE FUNCTION public.bcbm_es_ambulancia_unidad(p_unidad_id INT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.unidad u
    WHERE u.id = p_unidad_id
      AND (
        upper(btrim(u.codigo)) IN ('M-18', 'M-19', 'M-20')
        OR lower(COALESCE(u.tipo, '')) LIKE '%ambulancia%'
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.bcbm_participa_en_salida(p_salida_id INT, p_bombero_id INT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p_bombero_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.salida_unidad s
    WHERE s.id = p_salida_id
      AND (
        s.jefe_id = p_bombero_id
        OR s.operador_id = p_bombero_id
        OR EXISTS (
          SELECT 1
          FROM public.salida_participante sp
          WHERE sp.salida_id = s.id
            AND sp.bombero_id = p_bombero_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.bcbm_participa_en_emergencia(p_emergencia_id INT, p_bombero_id INT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p_bombero_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.salida_unidad s
    WHERE s.emergencia_id = p_emergencia_id
      AND (
        s.jefe_id = p_bombero_id
        OR s.operador_id = p_bombero_id
        OR EXISTS (
          SELECT 1
          FROM public.salida_participante sp
          WHERE sp.salida_id = s.id
            AND sp.bombero_id = p_bombero_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.bcbm_puede_operar_emergencia_campo(p_emergencia_id INT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user public.usuario := public.bcbm_usuario_actual();
  v_estado VARCHAR;
BEGIN
  IF v_user.id IS NULL THEN
    RETURN FALSE;
  END IF;
  IF v_user.rol IN ('ADMIN', 'DESPACHADOR') THEN
    RETURN TRUE;
  END IF;
  IF v_user.bombero_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT estado INTO v_estado FROM public.emergencia WHERE id = p_emergencia_id;
  IF NOT FOUND OR v_estado = 'CERRADA' THEN
    RETURN FALSE;
  END IF;

  -- Rol fijo JEFE_UNIDAD que participa en una salida de esta emergencia,
  -- O asignado como jefe_id en alguna salida de esta emergencia,
  -- O cualquier tripulante/paramédico/bombero a bordo de una ambulancia (M-18/M-19/M-20) en esta emergencia.
  RETURN EXISTS (
    SELECT 1
    FROM public.salida_unidad s
    WHERE s.emergencia_id = p_emergencia_id
      AND (
        s.jefe_id = v_user.bombero_id
        OR (
          v_user.rol = 'JEFE_UNIDAD'
          AND public.bcbm_participa_en_salida(s.id, v_user.bombero_id)
        )
        OR (
          public.bcbm_es_ambulancia_unidad(s.unidad_id)
          AND public.bcbm_participa_en_salida(s.id, v_user.bombero_id)
        )
      )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.bcbm_puede_marcar_llegada_salida(p_salida_id INT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user public.usuario := public.bcbm_usuario_actual();
  v_s public.salida_unidad;
  v_estado VARCHAR;
BEGIN
  IF v_user.id IS NULL THEN
    RETURN FALSE;
  END IF;
  IF v_user.rol IN ('ADMIN', 'DESPACHADOR') THEN
    RETURN TRUE;
  END IF;
  IF v_user.bombero_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_s FROM public.salida_unidad WHERE id = p_salida_id;
  IF NOT FOUND OR v_s.emergencia_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT estado INTO v_estado FROM public.emergencia WHERE id = v_s.emergencia_id;
  IF v_estado = 'CERRADA' THEN
    RETURN FALSE;
  END IF;

  RETURN (
    v_s.jefe_id = v_user.bombero_id
    OR (v_user.rol = 'JEFE_UNIDAD' AND public.bcbm_participa_en_salida(v_s.id, v_user.bombero_id))
    OR (public.bcbm_es_ambulancia_unidad(v_s.unidad_id) AND public.bcbm_participa_en_salida(v_s.id, v_user.bombero_id))
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.bcbm_es_ambulancia_unidad(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bcbm_participa_en_salida(INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bcbm_participa_en_emergencia(INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bcbm_puede_operar_emergencia_campo(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bcbm_puede_marcar_llegada_salida(INT) TO authenticated;

-- 4. Actualizar rpc_marcar_llegada (Cabina + Jefe de escena + tripulación de ambulancia)
CREATE OR REPLACE FUNCTION public.rpc_marcar_llegada(
  p_salida_id integer,
  p_fecha timestamp without time zone
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_usuario();
    v_unidad_id INT;
    v_salida public.salida_unidad;
    v_now TIMESTAMP := public.bcbm_now_managua();
BEGIN
    IF NOT public.bcbm_puede_marcar_llegada_salida(p_salida_id) THEN
        RAISE EXCEPTION 'Solo cabina, el jefe de unidad o la tripulación de ambulancia asignada pueden registrar la llegada.'
            USING ERRCODE = '42501';
    END IF;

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
$function$;

-- 5. Actualizar rpc_actualizar_estado_operativo_emergencia (Cabina + campo autorizado)
CREATE OR REPLACE FUNCTION public.rpc_actualizar_estado_operativo_emergencia(
  p_emergencia_id INT,
  p_estado_operativo VARCHAR,
  p_nota TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
  v_estado_acta VARCHAR;
  v_op VARCHAR := NULLIF(upper(btrim(COALESCE(p_estado_operativo, ''))), '');
  v_nota VARCHAR := NULLIF(left(btrim(COALESCE(p_nota, '')), 160), '');
  v_ahora TIMESTAMP WITHOUT TIME ZONE := public.bcbm_now_managua();
BEGIN
  v_user := public.bcbm_exigir_usuario();

  SELECT estado INTO v_estado_acta
    FROM public.emergencia
   WHERE id = p_emergencia_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La emergencia indicada no existe.';
  END IF;

  IF v_estado_acta = 'CERRADA' THEN
    RAISE EXCEPTION 'No se puede cambiar el estado operativo de un acta que ya está cerrada.';
  END IF;

  IF NOT public.bcbm_puede_operar_emergencia_campo(p_emergencia_id) THEN
    RAISE EXCEPTION 'No tienes permiso para actualizar el estado operativo de esta emergencia.'
      USING ERRCODE = '42501';
  END IF;

  IF v_op IS NOT NULL AND v_op NOT IN (
    'EN_RUTA',
    'EN_ESCENA',
    'COMBATE_ACTIVO',
    'INCENDIO_CONTROLADO',
    'LIQUIDACION_ENFRIAMIENTO',
    'BUSQUEDA_RESCATE',
    'ATENDIENDO_PACIENTE',
    'TRASLADO_HOSPITAL',
    'ENTREGADO_HOSPITAL',
    'ATENDIDO_EN_LUGAR',
    'SOLICITA_REFUERZO',
    'SITUACION_CONTROLADA',
    'RETORNANDO_ESTACION'
  ) THEN
    RAISE EXCEPTION 'Estado operativo inválido: %.', v_op;
  END IF;

  UPDATE public.emergencia
     SET estado_operativo = v_op,
         estado_operativo_nota = CASE WHEN v_op IS NULL THEN NULL ELSE v_nota END,
         estado_operativo_actualizado_en = CASE WHEN v_op IS NULL THEN NULL ELSE v_ahora END
   WHERE id = p_emergencia_id;

  RETURN jsonb_build_object(
    'emergencia_id', p_emergencia_id,
    'estado_operativo', v_op,
    'estado_operativo_nota', CASE WHEN v_op IS NULL THEN NULL ELSE v_nota END,
    'estado_operativo_actualizado_en', CASE WHEN v_op IS NULL THEN NULL ELSE to_char(v_ahora, 'YYYY-MM-DD"T"HH24:MI:SS') END
  );
END;
$$;

-- 6. Actualizar rpc_guardar_acta_oficial (Cabina + jefe de escena / tripulación de ambulancia en acta abierta)
CREATE OR REPLACE FUNCTION public.rpc_guardar_acta_oficial(
  p_emergencia_id INT,
  p_acta_formato VARCHAR,
  p_acta_datos JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
  v_estado_acta VARCHAR;
  v_datos JSONB := COALESCE(p_acta_datos, '{}'::jsonb);
  v_afectado_nombre VARCHAR;
  v_afectado_cedula VARCHAR;
  v_hospital_codigo VARCHAR;
  v_causa_probable VARCHAR;
  v_jefe_turno VARCHAR;
BEGIN
  v_user := public.bcbm_exigir_usuario();

  IF p_acta_formato NOT IN ('AMBULANCIA_M20', 'AMBULANCIA_M19', 'INCENDIOS', 'OTRAS_EMERGENCIAS') THEN
    RAISE EXCEPTION 'Formato de acta oficial inválido: %.', COALESCE(p_acta_formato, 'NULL');
  END IF;

  SELECT estado INTO v_estado_acta FROM public.emergencia WHERE id = p_emergencia_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La emergencia indicada no existe.';
  END IF;

  IF NOT public.bcbm_puede_operar_emergencia_campo(p_emergencia_id) THEN
    IF v_estado_acta = 'CERRADA' AND v_user.rol NOT IN ('ADMIN', 'DESPACHADOR') THEN
      RAISE EXCEPTION 'El acta ya fue cerrada por cabina y no puede modificarse desde campo.'
        USING ERRCODE = '42501';
    END IF;
    RAISE EXCEPTION 'No tienes permiso para editar el acta oficial de esta emergencia.'
      USING ERRCODE = '42501';
  END IF;

  IF p_acta_formato IN ('AMBULANCIA_M20', 'AMBULANCIA_M19') THEN
    v_afectado_nombre := NULLIF(btrim(COALESCE(v_datos->'paciente'->>'nombre', '')), '');
    v_afectado_cedula := NULLIF(btrim(COALESCE(v_datos->'paciente'->>'cedula', '')), '');
    v_hospital_codigo := NULLIF(btrim(COALESCE(v_datos->'centro_asistencial'->>'hospital_codigo', '')), '');
    v_causa_probable  := NULLIF(btrim(COALESCE(v_datos->'sample'->>'evento_trauma', '')), '');
    v_jefe_turno      := NULLIF(btrim(COALESCE(v_datos->>'responsable_unidad', '')), '');
  ELSIF p_acta_formato = 'INCENDIOS' THEN
    v_afectado_nombre := NULLIF(btrim(COALESCE(v_datos->'areas'->0->>'nombre', '')), '');
    v_afectado_cedula := NULLIF(btrim(COALESCE(v_datos->'areas'->0->>'cedula', '')), '');
    v_causa_probable  := NULLIF(btrim(COALESCE(v_datos->'investigacion'->>'causa', '')), '');
    v_jefe_turno      := NULLIF(btrim(COALESCE(v_datos->>'personal_actuante', '')), '');
  ELSE
    v_afectado_nombre := NULLIF(btrim(COALESCE(v_datos->'afectado'->>'nombre', '')), '');
    v_afectado_cedula := NULLIF(btrim(COALESCE(v_datos->'afectado'->>'cedula', '')), '');
    v_jefe_turno      := NULLIF(btrim(COALESCE(v_datos->>'personal_actuante', '')), '');
  END IF;

  UPDATE public.emergencia
     SET acta_formato = p_acta_formato,
         acta_datos = v_datos,
         afectado_nombre = COALESCE(left(v_afectado_nombre, 140), afectado_nombre),
         afectado_cedula = COALESCE(left(v_afectado_cedula, 30), afectado_cedula),
         hospital_codigo = COALESCE(left(v_hospital_codigo, 20), hospital_codigo),
         causa_probable  = COALESCE(left(v_causa_probable, 200), causa_probable),
         jefe_turno_nombre = COALESCE(left(v_jefe_turno, 120), jefe_turno_nombre)
   WHERE id = p_emergencia_id;
END;
$$;

-- 7. Actualizar rpc_registrar_evidencia (Cabina + cualquier tripulante en su emergencia abierta)
CREATE OR REPLACE FUNCTION public.rpc_registrar_evidencia(
  p_entidad text,
  p_entidad_id integer,
  p_nombre_archivo text,
  p_storage_path text,
  p_mime_type text,
  p_tamano_bytes integer,
  p_descripcion text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_actor public.usuario;
    v_ent VARCHAR(20) := upper(btrim(COALESCE(p_entidad,'')));
    v_estado_em VARCHAR;
    v_id INT;
BEGIN
    IF v_ent = 'EMERGENCIA' THEN
        v_actor := public.bcbm_exigir_usuario();
        SELECT estado INTO v_estado_em FROM public.emergencia WHERE id = p_entidad_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'La emergencia indicada no existe.' USING ERRCODE = '22023';
        END IF;
        IF v_actor.rol NOT IN ('ADMIN', 'DESPACHADOR') THEN
            IF v_estado_em = 'CERRADA' OR NOT public.bcbm_participa_en_emergencia(p_entidad_id, v_actor.bombero_id) THEN
                RAISE EXCEPTION 'Solo puedes subir evidencias de una emergencia abierta en la que participas.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    ELSIF v_ent = 'MANTENIMIENTO' THEN
        v_actor := public.bcbm_exigir_admin();
        IF NOT EXISTS (SELECT 1 FROM public.mantenimiento_equipo WHERE id = p_entidad_id) THEN
            RAISE EXCEPTION 'El mantenimiento indicado no existe.' USING ERRCODE = '22023';
        END IF;
    ELSE
        RAISE EXCEPTION 'Tipo de entidad de evidencia inválido.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.evidencia_adjunto (entidad, entidad_id, nombre_archivo, storage_path, mime_type, tamano_bytes, descripcion, subido_por, subido_en)
    VALUES (v_ent, p_entidad_id, left(btrim(COALESCE(p_nombre_archivo,'archivo')),180), btrim(p_storage_path), left(btrim(COALESCE(p_mime_type,'application/octet-stream')),80), p_tamano_bytes, NULLIF(left(btrim(COALESCE(p_descripcion,'')),200),''), v_actor.id, public.bcbm_now_managua())
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$function$;

-- 8. Actualizar rpc_inicio_resumen para que JEFE_UNIDAD vea el perfil operativo personal
CREATE OR REPLACE FUNCTION public.rpc_inicio_resumen()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    IF v_actor.rol IN ('BOMBERO', 'JEFE_UNIDAD') THEN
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

    SELECT COALESCE(jsonb_agg(jsonb_build_object('fecha', d.dia::date, 'cantidad', COALESCE(c.cnt, 0)) ORDER BY d.dia), '[]'::jsonb)
    INTO v_semana
    FROM generate_series(v_hoy - 6, v_hoy, INTERVAL '1 day') AS d(dia)
    LEFT JOIN (
        SELECT fecha_hora::date AS dia, count(*) AS cnt
        FROM public.emergencia
        WHERE fecha_hora >= (v_hoy - 6)::timestamp AND fecha_hora < (v_hoy + 1)::timestamp
        GROUP BY fecha_hora::date
    ) c ON c.dia = d.dia::date;

    SELECT COALESCE(jsonb_agg(jsonb_build_object('estado', estado, 'cantidad', cnt) ORDER BY estado), '[]'::jsonb)
    INTO v_estado_unidades
    FROM (
        SELECT estado, count(*) AS cnt FROM public.unidad GROUP BY estado
    ) u;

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
$function$;

-- 9. Políticas RLS acotadas para lectura de "Mi salida activa" (aislamiento por bombero_id)
DROP POLICY IF EXISTS emergencia_select_policy ON public.emergencia;
CREATE POLICY emergencia_select_policy ON public.emergencia
  FOR SELECT TO authenticated
  USING (
    public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR')
    OR public.bcbm_participa_en_emergencia(id, public.bcbm_bombero_id_actual())
  );

DROP POLICY IF EXISTS salida_unidad_select_policy ON public.salida_unidad;
CREATE POLICY salida_unidad_select_policy ON public.salida_unidad
  FOR SELECT TO authenticated
  USING (
    public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR')
    OR public.bcbm_participa_en_salida(id, public.bcbm_bombero_id_actual())
  );

DROP POLICY IF EXISTS salida_participante_select_policy ON public.salida_participante;
CREATE POLICY salida_participante_select_policy ON public.salida_participante
  FOR SELECT TO authenticated
  USING (
    public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR')
    OR public.bcbm_participa_en_salida(salida_id, public.bcbm_bombero_id_actual())
  );

DROP POLICY IF EXISTS evidencia_select_policy ON public.evidencia_adjunto;
CREATE POLICY evidencia_select_policy ON public.evidencia_adjunto
  FOR SELECT TO authenticated
  USING (
    (entidad = 'EMERGENCIA' AND (
      public.bcbm_rol_actual() IN ('ADMIN', 'DESPACHADOR')
      OR public.bcbm_participa_en_emergencia(entidad_id, public.bcbm_bombero_id_actual())
    ))
    OR (entidad = 'MANTENIMIENTO' AND public.bcbm_rol_actual() IS NOT NULL)
  );

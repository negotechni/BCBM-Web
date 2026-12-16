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

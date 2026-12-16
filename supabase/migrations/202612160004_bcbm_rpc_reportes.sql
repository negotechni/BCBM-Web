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

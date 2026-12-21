-- Migración: Historial de recorrido / ruta GPS por unidad (Opción A + Opción B)

CREATE TABLE IF NOT EXISTS unidad_ubicacion_historial (
  id BIGSERIAL PRIMARY KEY,
  unidad_id INT NOT NULL REFERENCES unidad(id) ON DELETE CASCADE,
  salida_id INT REFERENCES salida_unidad(id) ON DELETE SET NULL,
  fuente VARCHAR(20) NOT NULL DEFAULT 'PWA' CHECK (fuente IN ('PWA', 'TRACCAR')),
  latitud DOUBLE PRECISION NOT NULL CHECK (latitud >= -90 AND latitud <= 90),
  longitud DOUBLE PRECISION NOT NULL CHECK (longitud >= -180 AND longitud <= 180),
  velocidad_kmh NUMERIC(6,1) CHECK (velocidad_kmh IS NULL OR velocidad_kmh >= 0),
  rumbo NUMERIC(5,1) CHECK (rumbo IS NULL OR (rumbo >= 0 AND rumbo <= 360)),
  precision_m NUMERIC(8,1) CHECK (precision_m IS NULL OR precision_m >= 0),
  bateria_pct SMALLINT CHECK (bateria_pct IS NULL OR (bateria_pct >= 0 AND bateria_pct <= 100)),
  registrado_en TIMESTAMP NOT NULL DEFAULT bcbm_now_managua()
);

CREATE INDEX IF NOT EXISTS idx_unidad_ubicacion_hist_unidad_fecha
  ON unidad_ubicacion_historial (unidad_id, registrado_en DESC);

CREATE INDEX IF NOT EXISTS idx_unidad_ubicacion_hist_salida
  ON unidad_ubicacion_historial (salida_id, registrado_en ASC)
  WHERE salida_id IS NOT NULL;

ALTER TABLE unidad_ubicacion_historial ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "unidad_ubicacion_hist_select_auth" ON unidad_ubicacion_historial;
CREATE POLICY "unidad_ubicacion_hist_select_auth"
  ON unidad_ubicacion_historial
  FOR SELECT
  TO authenticated
  USING ((public.bcbm_usuario_actual()).id IS NOT NULL);

GRANT SELECT ON TABLE unidad_ubicacion_historial TO authenticated;
GRANT ALL ON TABLE unidad_ubicacion_historial TO service_role;
GRANT USAGE, SELECT ON SEQUENCE unidad_ubicacion_historial_id_seq TO service_role;

CREATE OR REPLACE FUNCTION bcbm_guardar_punto_historial_gps(
  p_unidad_id INT,
  p_fuente VARCHAR,
  p_latitud DOUBLE PRECISION,
  p_longitud DOUBLE PRECISION,
  p_velocidad_kmh NUMERIC DEFAULT NULL,
  p_rumbo NUMERIC DEFAULT NULL,
  p_precision_m NUMERIC DEFAULT NULL,
  p_bateria_pct SMALLINT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMP := bcbm_now_managua();
  v_last RECORD;
  v_dist_m DOUBLE PRECISION := 999999;
  v_salida_id INT;
BEGIN
  SELECT latitud, longitud, registrado_en
    INTO v_last
    FROM unidad_ubicacion_historial
   WHERE unidad_id = p_unidad_id
   ORDER BY registrado_en DESC, id DESC
   LIMIT 1;

  IF FOUND THEN
    v_dist_m := 6371000 * 2 * asin(sqrt(
      power(sin(radians((p_latitud - v_last.latitud) / 2)), 2) +
      cos(radians(v_last.latitud)) * cos(radians(p_latitud)) *
      power(sin(radians((p_longitud - v_last.longitud) / 2)), 2)
    ));

    IF v_dist_m < 15 AND EXTRACT(EPOCH FROM (v_now - v_last.registrado_en)) < 60 THEN
      RETURN;
    END IF;
  END IF;

  SELECT s.id INTO v_salida_id
    FROM salida_unidad s
   WHERE s.unidad_id = p_unidad_id
     AND s.retorno IS NULL
   ORDER BY s.salida DESC
   LIMIT 1;

  INSERT INTO unidad_ubicacion_historial (
    unidad_id, salida_id, fuente, latitud, longitud,
    velocidad_kmh, rumbo, precision_m, bateria_pct, registrado_en
  ) VALUES (
    p_unidad_id,
    v_salida_id,
    CASE WHEN p_fuente = 'TRACCAR' THEN 'TRACCAR' ELSE 'PWA' END,
    p_latitud,
    p_longitud,
    CASE WHEN p_velocidad_kmh IS NOT NULL AND p_velocidad_kmh >= 0 THEN round(p_velocidad_kmh, 1) ELSE NULL END,
    CASE WHEN p_rumbo IS NOT NULL AND p_rumbo >= 0 AND p_rumbo <= 360 THEN round(p_rumbo, 1) ELSE NULL END,
    CASE WHEN p_precision_m IS NOT NULL AND p_precision_m >= 0 THEN round(p_precision_m, 1) ELSE NULL END,
    CASE WHEN p_bateria_pct IS NOT NULL AND p_bateria_pct BETWEEN 0 AND 100 THEN p_bateria_pct ELSE NULL END,
    v_now
  );
END;
$$;

GRANT EXECUTE ON FUNCTION bcbm_guardar_punto_historial_gps(INT, VARCHAR, DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, NUMERIC, NUMERIC, SMALLINT) TO service_role;

CREATE OR REPLACE FUNCTION rpc_gps_reportar_ubicacion(
  p_unidad_id INT,
  p_latitud DOUBLE PRECISION,
  p_longitud DOUBLE PRECISION,
  p_velocidad_kmh NUMERIC DEFAULT NULL,
  p_rumbo NUMERIC DEFAULT NULL,
  p_precision_m NUMERIC DEFAULT NULL,
  p_bateria_pct SMALLINT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
BEGIN
  v_user := public.bcbm_exigir_usuario();

  IF NOT EXISTS (SELECT 1 FROM unidad WHERE id = p_unidad_id) THEN
    RAISE EXCEPTION 'La unidad seleccionada no existe.';
  END IF;

  IF p_latitud < -90 OR p_latitud > 90 OR p_longitud < -180 OR p_longitud > 180 THEN
    RAISE EXCEPTION 'Coordenadas GPS fuera de rango válido.';
  END IF;

  INSERT INTO unidad_ubicacion (
    unidad_id, activo, fuente, latitud, longitud, velocidad_kmh, rumbo, precision_m, bateria_pct, reportado_por, actualizado_en
  ) VALUES (
    p_unidad_id, true, 'PWA', p_latitud, p_longitud,
    CASE WHEN p_velocidad_kmh IS NOT NULL AND p_velocidad_kmh >= 0 THEN round(p_velocidad_kmh, 1) ELSE NULL END,
    CASE WHEN p_rumbo IS NOT NULL AND p_rumbo >= 0 AND p_rumbo <= 360 THEN round(p_rumbo, 1) ELSE NULL END,
    CASE WHEN p_precision_m IS NOT NULL AND p_precision_m >= 0 THEN round(p_precision_m, 1) ELSE NULL END,
    CASE WHEN p_bateria_pct IS NOT NULL AND p_bateria_pct BETWEEN 0 AND 100 THEN p_bateria_pct ELSE NULL END,
    v_user.id,
    bcbm_now_managua()
  )
  ON CONFLICT (unidad_id) DO UPDATE SET
    activo = true,
    fuente = 'PWA',
    latitud = EXCLUDED.latitud,
    longitud = EXCLUDED.longitud,
    velocidad_kmh = EXCLUDED.velocidad_kmh,
    rumbo = EXCLUDED.rumbo,
    precision_m = EXCLUDED.precision_m,
    bateria_pct = EXCLUDED.bateria_pct,
    reportado_por = EXCLUDED.reportado_por,
    actualizado_en = bcbm_now_managua();

  PERFORM public.bcbm_guardar_punto_historial_gps(
    p_unidad_id, 'PWA', p_latitud, p_longitud, p_velocidad_kmh, p_rumbo, p_precision_m, p_bateria_pct
  );
END;
$$;

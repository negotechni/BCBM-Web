-- Migración: Opción B — Rastreo GPS 24/7 en segundo plano vía Traccar Client (protocolo OsmAnd / JSON)

ALTER TABLE unidad_ubicacion
  ADD COLUMN IF NOT EXISTS fuente VARCHAR(20) NOT NULL DEFAULT 'PWA'
    CHECK (fuente IN ('PWA', 'TRACCAR'));

CREATE TABLE IF NOT EXISTS gps_config (
  id INT PRIMARY KEY CHECK (id = 1),
  traccar_activo BOOLEAN NOT NULL DEFAULT true,
  traccar_token VARCHAR(120) NOT NULL,
  actualizado_por INT REFERENCES usuario(id),
  actualizado_en TIMESTAMP NOT NULL DEFAULT bcbm_now_managua()
);

ALTER TABLE gps_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gps_config_no_direct_access" ON gps_config;
CREATE POLICY "gps_config_no_direct_access"
  ON gps_config
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

GRANT ALL ON TABLE gps_config TO service_role;

INSERT INTO gps_config (id, traccar_activo, traccar_token)
VALUES (1, true, encode(gen_random_bytes(16), 'hex'))
ON CONFLICT (id) DO NOTHING;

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
END;
$$;

CREATE OR REPLACE FUNCTION rpc_obtener_gps_config()
RETURNS TABLE (
  traccar_activo BOOLEAN,
  traccar_token VARCHAR,
  actualizado_en TIMESTAMP
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
BEGIN
  v_user := public.bcbm_exigir_admin();
  RETURN QUERY
  SELECT g.traccar_activo, g.traccar_token, g.actualizado_en
  FROM gps_config g
  WHERE g.id = 1;
END;
$$;

CREATE OR REPLACE FUNCTION rpc_actualizar_gps_config(
  p_traccar_activo BOOLEAN,
  p_rotar_token BOOLEAN DEFAULT false
)
RETURNS TABLE (
  traccar_activo BOOLEAN,
  traccar_token VARCHAR,
  actualizado_en TIMESTAMP
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
BEGIN
  v_user := public.bcbm_exigir_admin();

  UPDATE gps_config
     SET traccar_activo = COALESCE(p_traccar_activo, gps_config.traccar_activo),
         traccar_token = CASE
           WHEN p_rotar_token THEN encode(gen_random_bytes(16), 'hex')
           ELSE gps_config.traccar_token
         END,
         actualizado_por = v_user.id,
         actualizado_en = bcbm_now_managua()
   WHERE id = 1;

  RETURN QUERY
  SELECT g.traccar_activo, g.traccar_token, g.actualizado_en
  FROM gps_config g
  WHERE g.id = 1;
END;
$$;

GRANT EXECUTE ON FUNCTION rpc_obtener_gps_config() TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_actualizar_gps_config(BOOLEAN, BOOLEAN) TO authenticated;

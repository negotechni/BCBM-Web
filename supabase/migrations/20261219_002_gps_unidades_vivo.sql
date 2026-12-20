-- Migración: Rastreo GPS en vivo de unidades desde PWA (Opción A)
-- Tabla unidad_ubicacion + RLS + RPCs seguros + Supabase Realtime

CREATE TABLE IF NOT EXISTS unidad_ubicacion (
  unidad_id INT PRIMARY KEY REFERENCES unidad(id) ON DELETE CASCADE,
  activo BOOLEAN NOT NULL DEFAULT true,
  latitud DOUBLE PRECISION NOT NULL CHECK (latitud >= -90 AND latitud <= 90),
  longitud DOUBLE PRECISION NOT NULL CHECK (longitud >= -180 AND longitud <= 180),
  velocidad_kmh NUMERIC(6,1) CHECK (velocidad_kmh IS NULL OR velocidad_kmh >= 0),
  rumbo NUMERIC(5,1) CHECK (rumbo IS NULL OR (rumbo >= 0 AND rumbo <= 360)),
  precision_m NUMERIC(8,1) CHECK (precision_m IS NULL OR precision_m >= 0),
  bateria_pct SMALLINT CHECK (bateria_pct IS NULL OR (bateria_pct >= 0 AND bateria_pct <= 100)),
  reportado_por INT REFERENCES usuario(id),
  actualizado_en TIMESTAMP NOT NULL DEFAULT bcbm_now_managua()
);

ALTER TABLE unidad_ubicacion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "unidad_ubicacion_select_auth" ON unidad_ubicacion;
CREATE POLICY "unidad_ubicacion_select_auth"
  ON unidad_ubicacion
  FOR SELECT
  TO authenticated
  USING ((public.bcbm_usuario_actual()).id IS NOT NULL);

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
    unidad_id, activo, latitud, longitud, velocidad_kmh, rumbo, precision_m, bateria_pct, reportado_por, actualizado_en
  ) VALUES (
    p_unidad_id, true, p_latitud, p_longitud,
    CASE WHEN p_velocidad_kmh IS NOT NULL AND p_velocidad_kmh >= 0 THEN round(p_velocidad_kmh, 1) ELSE NULL END,
    CASE WHEN p_rumbo IS NOT NULL AND p_rumbo >= 0 AND p_rumbo <= 360 THEN round(p_rumbo, 1) ELSE NULL END,
    CASE WHEN p_precision_m IS NOT NULL AND p_precision_m >= 0 THEN round(p_precision_m, 1) ELSE NULL END,
    CASE WHEN p_bateria_pct IS NOT NULL AND p_bateria_pct BETWEEN 0 AND 100 THEN p_bateria_pct ELSE NULL END,
    v_user.id,
    bcbm_now_managua()
  )
  ON CONFLICT (unidad_id) DO UPDATE SET
    activo = true,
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

CREATE OR REPLACE FUNCTION rpc_gps_detener_ubicacion(p_unidad_id INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.usuario;
BEGIN
  v_user := public.bcbm_exigir_usuario();

  UPDATE unidad_ubicacion
     SET activo = false,
         actualizado_en = bcbm_now_managua()
   WHERE unidad_id = p_unidad_id;
END;
$$;

GRANT SELECT ON TABLE unidad_ubicacion TO authenticated;
GRANT ALL ON TABLE unidad_ubicacion TO service_role;
GRANT EXECUTE ON FUNCTION rpc_gps_reportar_ubicacion(INT, DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, NUMERIC, NUMERIC, SMALLINT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_gps_detener_ubicacion(INT) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'unidad_ubicacion'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE unidad_ubicacion;
  END IF;
END $$;

-- Migración: 4 Actas Oficiales BCBM (M-20, M-19, Incendios, Otras Emergencias)
-- + Catálogo oficial de usos de unidad y flota completa de 17 unidades BCBM.

ALTER TABLE emergencia
  ADD COLUMN IF NOT EXISTS acta_formato VARCHAR(30)
    CHECK (acta_formato IS NULL OR acta_formato IN ('AMBULANCIA_M20', 'AMBULANCIA_M19', 'INCENDIOS', 'OTRAS_EMERGENCIAS')),
  ADD COLUMN IF NOT EXISTS acta_datos JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION rpc_guardar_acta_oficial(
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
  v_rol VARCHAR;
  v_uid INT;
  v_datos JSONB := COALESCE(p_acta_datos, '{}'::jsonb);
  v_afectado_nombre VARCHAR;
  v_afectado_cedula VARCHAR;
  v_hospital_codigo VARCHAR;
  v_causa_probable VARCHAR;
  v_jefe_turno VARCHAR;
BEGIN
  SELECT id, rol INTO v_uid, v_rol FROM bcbm_current_user();
  IF v_uid IS NULL OR v_rol NOT IN ('ADMIN', 'DESPACHADOR') THEN
    RAISE EXCEPTION 'No tienes permiso para guardar actas oficiales de emergencia.';
  END IF;

  IF p_acta_formato NOT IN ('AMBULANCIA_M20', 'AMBULANCIA_M19', 'INCENDIOS', 'OTRAS_EMERGENCIAS') THEN
    RAISE EXCEPTION 'Formato de acta oficial inválido: %.', COALESCE(p_acta_formato, 'NULL');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM emergencia WHERE id = p_emergencia_id) THEN
    RAISE EXCEPTION 'La emergencia indicada no existe.';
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

  UPDATE emergencia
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

GRANT EXECUTE ON FUNCTION rpc_guardar_acta_oficial(INT, VARCHAR, JSONB) TO authenticated;

INSERT INTO opcion_catalogo (grupo, nombre, activo)
SELECT 'TIPO_UNIDAD', v.nombre, true
FROM (VALUES
  ('Ambulancia'),
  ('Rescate e incendios'),
  ('Cisterna'),
  ('Gestiones Administrativas'),
  ('Rescate'),
  ('Escalera'),
  ('DPC'),
  ('Comandante'),
  ('Mecánicos')
) AS v(nombre)
WHERE NOT EXISTS (
  SELECT 1 FROM opcion_catalogo oc
  WHERE oc.grupo = 'TIPO_UNIDAD' AND lower(oc.nombre) = lower(v.nombre)
);

INSERT INTO unidad (codigo, tipo, estado)
VALUES
  ('M-18', 'Ambulancia', 'DISPONIBLE'),
  ('M-19', 'Ambulancia', 'DISPONIBLE'),
  ('M-20', 'Ambulancia', 'DISPONIBLE'),
  ('M-43', 'Rescate e incendios', 'DISPONIBLE'),
  ('M-44', 'Rescate e incendios', 'DISPONIBLE'),
  ('M-41', 'Rescate e incendios', 'DISPONIBLE'),
  ('M-50', 'Rescate e incendios', 'DISPONIBLE'),
  ('M-66', 'Rescate e incendios', 'DISPONIBLE'),
  ('M-49', 'Cisterna', 'DISPONIBLE'),
  ('M-46', 'Gestiones Administrativas', 'DISPONIBLE'),
  ('M-4',  'Gestiones Administrativas', 'DISPONIBLE'),
  ('M-45', 'Rescate', 'DISPONIBLE'),
  ('M-47', 'Escalera', 'DISPONIBLE'),
  ('M-34', 'Escalera', 'DISPONIBLE'),
  ('M-3',  'DPC', 'DISPONIBLE'),
  ('M-1',  'Comandante', 'DISPONIBLE'),
  ('M-8',  'Mecánicos', 'DISPONIBLE')
ON CONFLICT (codigo) DO UPDATE SET tipo = EXCLUDED.tipo;

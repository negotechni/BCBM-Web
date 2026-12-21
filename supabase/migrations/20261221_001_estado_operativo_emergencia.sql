-- Migración: Estado operativo / situación por radio en tiempo real para emergencias
-- Permite reportar avances desde cabina (Incendio controlado, Combate activo, En escena,
-- En traslado al hospital, Entregado en hospital, etc.) sin alterar el ciclo contable
-- REPORTADA / EN_CURSO / CERRADA usado por reportes y cierre de actas.

ALTER TABLE public.emergencia
  ADD COLUMN IF NOT EXISTS estado_operativo VARCHAR(40)
    CHECK (
      estado_operativo IS NULL OR estado_operativo IN (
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
      )
    ),
  ADD COLUMN IF NOT EXISTS estado_operativo_nota VARCHAR(160),
  ADD COLUMN IF NOT EXISTS estado_operativo_actualizado_en TIMESTAMP WITHOUT TIME ZONE;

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
  v_user := public.bcbm_exigir_cabina();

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

GRANT EXECUTE ON FUNCTION public.rpc_actualizar_estado_operativo_emergencia(INT, VARCHAR, TEXT) TO authenticated;

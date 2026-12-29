-- Agrega numero_carnet a public.bombero, permite cedula opcional (nullable),
-- actualiza rpc_guardar_bombero y sincroniza catálogos oficiales de RANGO y COMPANIA.

ALTER TABLE public.bombero
  ADD COLUMN IF NOT EXISTS numero_carnet VARCHAR(20);

ALTER TABLE public.bombero
  ALTER COLUMN cedula DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS bombero_numero_carnet_key
  ON public.bombero (numero_carnet)
  WHERE numero_carnet IS NOT NULL;

-- Normalizar capitalización de rangos existentes en opcion_catalogo
UPDATE public.opcion_catalogo SET nombre = 'Cabo Primero'     WHERE grupo = 'RANGO' AND lower(nombre) = 'cabo primero';
UPDATE public.opcion_catalogo SET nombre = 'Cabo Segundo'     WHERE grupo = 'RANGO' AND lower(nombre) = 'cabo segundo';
UPDATE public.opcion_catalogo SET nombre = 'Sargento Primero' WHERE grupo = 'RANGO' AND lower(nombre) = 'sargento primero';
UPDATE public.opcion_catalogo SET nombre = 'Sargento Segundo' WHERE grupo = 'RANGO' AND lower(nombre) = 'sargento segundo';

INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
VALUES
  ('RANGO', 'Comandante', true),
  ('RANGO', 'Mayor', true),
  ('RANGO', 'Capitán', true),
  ('RANGO', 'Teniente', true),
  ('RANGO', 'Subteniente', true),
  ('RANGO', 'Sargento Primero', true),
  ('RANGO', 'Sargento Segundo', true),
  ('RANGO', 'Cabo Primero', true),
  ('RANGO', 'Cabo Segundo', true),
  ('RANGO', 'Bombero', true)
ON CONFLICT (grupo, lower(nombre)) DO UPDATE SET nombre = EXCLUDED.nombre, activo = true;

-- Desactivar abreviaturas anteriores de compañía y habilitar las 12 oficiales del BCBM
UPDATE public.opcion_catalogo
SET activo = false
WHERE grupo = 'COMPANIA'
  AND nombre IN (
    '1er Compañía', '2da Compañía', '3er Compañía',
    '4ta Compañía', '5ta Compañía', '6ta Compañía', '7ma Compañía'
  );

INSERT INTO public.opcion_catalogo (grupo, nombre, activo)
VALUES
  ('COMPANIA', 'Junta Directiva', true),
  ('COMPANIA', 'Comité Asesor Permanente', true),
  ('COMPANIA', 'Brigada Infantil', true),
  ('COMPANIA', 'Administración', true),
  ('COMPANIA', 'Compañía Emérita', true),
  ('COMPANIA', 'Primera Compañía', true),
  ('COMPANIA', 'Segunda Compañía', true),
  ('COMPANIA', 'Tercera Compañía', true),
  ('COMPANIA', 'Cuarta Compañía', true),
  ('COMPANIA', 'Quinta Compañía', true),
  ('COMPANIA', 'Sexta Compañía', true),
  ('COMPANIA', 'Séptima Compañía', true)
ON CONFLICT (grupo, lower(nombre)) DO UPDATE SET nombre = EXCLUDED.nombre, activo = true;

-- Actualizar rpc_guardar_bombero para soportar numero_carnet y cedula opcional
DROP FUNCTION IF EXISTS public.rpc_guardar_bombero(integer, text, text, text, text, text, date, text, text);

CREATE OR REPLACE FUNCTION public.rpc_guardar_bombero(
    p_id integer,
    p_nombre text,
    p_apellido text,
    p_cedula text,
    p_rango text,
    p_telefono text,
    p_fecha_ingreso date,
    p_compania text,
    p_escuadra text,
    p_numero_carnet text DEFAULT NULL
)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_nombre TEXT := btrim(COALESCE(p_nombre, ''));
    v_apellido TEXT := btrim(COALESCE(p_apellido, ''));
    v_cedula TEXT := NULLIF(btrim(COALESCE(p_cedula, '')), '');
    v_carnet TEXT := NULLIF(btrim(COALESCE(p_numero_carnet, '')), '');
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
    IF v_cedula IS NULL AND v_carnet IS NULL THEN
        RAISE EXCEPTION 'Indica el número de carnet o la cédula del bombero.' USING ERRCODE = '22023';
    END IF;
    IF v_cedula IS NOT NULL AND length(v_cedula) > 20 THEN
        RAISE EXCEPTION 'La cédula debe tener máximo 20 caracteres.' USING ERRCODE = '22023';
    END IF;
    IF v_carnet IS NOT NULL AND length(v_carnet) > 20 THEN
        RAISE EXCEPTION 'El número de carnet debe tener máximo 20 caracteres.' USING ERRCODE = '22023';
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

    IF v_cedula IS NOT NULL AND EXISTS (SELECT 1 FROM public.bombero WHERE cedula = v_cedula AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe un bombero registrado con esa cédula.' USING ERRCODE = '23505';
    END IF;

    IF v_carnet IS NOT NULL AND EXISTS (SELECT 1 FROM public.bombero WHERE numero_carnet = v_carnet AND id <> COALESCE(p_id, -1)) THEN
        RAISE EXCEPTION 'Ya existe un bombero registrado con ese número de carnet.' USING ERRCODE = '23505';
    END IF;

    PERFORM public._bcbm_validar_catalogo('RANGO', v_rango, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.rango END);
    IF v_compania IS NOT NULL THEN
        PERFORM public._bcbm_validar_catalogo('COMPANIA', v_compania, CASE WHEN p_id IS NULL THEN NULL ELSE v_actual.compania END);
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.bombero (nombre, apellido, cedula, numero_carnet, rango, telefono, fecha_ingreso, compania, escuadra)
        VALUES (v_nombre, v_apellido, v_cedula, v_carnet, v_rango, v_telefono, p_fecha_ingreso, v_compania, v_escuadra)
        RETURNING id INTO v_res_id;
    ELSE
        UPDATE public.bombero
        SET nombre = v_nombre,
            apellido = v_apellido,
            cedula = v_cedula,
            numero_carnet = v_carnet,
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
$function$;

GRANT EXECUTE ON FUNCTION public.rpc_guardar_bombero(integer, text, text, text, text, text, date, text, text, text) TO authenticated;

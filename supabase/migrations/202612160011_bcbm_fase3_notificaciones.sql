-- ==============================================================================
-- BCBM Systems Web — Migración 011: Fase 3 (Notificaciones operativas rápidas)
-- Configuración segura de Telegram/WhatsApp y bitácora de entregas.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.notificacion_config (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    telegram_activo BOOLEAN NOT NULL DEFAULT FALSE,
    telegram_bot_token TEXT,
    telegram_chat_id VARCHAR(80),
    notificar_nueva_emergencia BOOLEAN NOT NULL DEFAULT TRUE,
    solo_alta_critica BOOLEAN NOT NULL DEFAULT TRUE,
    notificar_despacho BOOLEAN NOT NULL DEFAULT TRUE,
    whatsapp_numero_grupo VARCHAR(30),
    actualizado_por INT REFERENCES public.usuario(id),
    actualizado_en TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua()
);

INSERT INTO public.notificacion_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.notificacion_log (
    id SERIAL PRIMARY KEY,
    fecha_hora TIMESTAMP NOT NULL DEFAULT public.bcbm_now_managua(),
    canal VARCHAR(20) NOT NULL CHECK (canal IN ('TELEGRAM', 'WHATSAPP', 'NAVEGADOR')),
    evento VARCHAR(40) NOT NULL,
    destinatario VARCHAR(120),
    resumen VARCHAR(200) NOT NULL,
    estado VARCHAR(20) NOT NULL CHECK (estado IN ('ENVIADO', 'ERROR', 'OMITIDO')),
    detalle_error TEXT,
    registrado_por INT REFERENCES public.usuario(id)
);

CREATE INDEX IF NOT EXISTS idx_notificacion_log_fecha
    ON public.notificacion_log (fecha_hora DESC, id DESC);

-- RLS y privilegios mínimos
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['notificacion_config', 'notificacion_log']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', t);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', t);
        EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role;', t);
    END LOOP;
END $$;

GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- notificacion_config contiene el token del bot: SOLO service_role/backend (0 acceso directo desde navegador)
DROP POLICY IF EXISTS notificacion_config_select_policy ON public.notificacion_config;
CREATE POLICY notificacion_config_select_policy ON public.notificacion_config
    FOR SELECT TO authenticated
    USING (FALSE);

DROP POLICY IF EXISTS notificacion_log_select_policy ON public.notificacion_log;
CREATE POLICY notificacion_log_select_policy ON public.notificacion_log
    FOR SELECT TO authenticated
    USING (public.bcbm_rol_actual() = 'ADMIN');

CREATE OR REPLACE FUNCTION public.rpc_guardar_notificacion_config(
    p_telegram_activo BOOLEAN,
    p_telegram_bot_token TEXT,
    p_telegram_chat_id TEXT,
    p_notificar_nueva_emergencia BOOLEAN,
    p_solo_alta_critica BOOLEAN,
    p_notificar_despacho BOOLEAN,
    p_whatsapp_numero_grupo TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor public.usuario := public.bcbm_exigir_admin();
    v_token_clean TEXT := NULLIF(btrim(COALESCE(p_telegram_bot_token, '')), '');
BEGIN
    UPDATE public.notificacion_config
    SET telegram_activo = COALESCE(p_telegram_activo, FALSE),
        telegram_bot_token = COALESCE(v_token_clean, telegram_bot_token),
        telegram_chat_id = NULLIF(left(btrim(COALESCE(p_telegram_chat_id, '')), 80), ''),
        notificar_nueva_emergencia = COALESCE(p_notificar_nueva_emergencia, TRUE),
        solo_alta_critica = COALESCE(p_solo_alta_critica, TRUE),
        notificar_despacho = COALESCE(p_notificar_despacho, TRUE),
        whatsapp_numero_grupo = NULLIF(left(btrim(COALESCE(p_whatsapp_numero_grupo, '')), 30), ''),
        actualizado_por = v_actor.id,
        actualizado_en = public.bcbm_now_managua()
    WHERE id = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_guardar_notificacion_config(BOOLEAN, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_guardar_notificacion_config(BOOLEAN, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) TO authenticated, service_role;

import { NextResponse } from 'next/server';
import { probarTelegramConfig } from '@/lib/notifications/telegram';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    await exigirSesion(['ADMIN']);
    const admin = createServiceRoleClient();

    const [{ data: cfg, error: cErr }, { data: logs, error: lErr }] = await Promise.all([
      admin
        .from('notificacion_config')
        .select(
          'telegram_activo, telegram_bot_token, telegram_chat_id, notificar_nueva_emergencia, solo_alta_critica, notificar_despacho, whatsapp_numero_grupo, actualizado_en',
        )
        .eq('id', 1)
        .maybeSingle(),
      admin
        .from('notificacion_log')
        .select('id, fecha_hora, canal, evento, destinatario, resumen, estado, detalle_error')
        .order('fecha_hora', { ascending: false })
        .order('id', { ascending: false })
        .limit(40),
    ]);

    if (cErr) throw cErr;
    if (lErr) throw lErr;

    return NextResponse.json({
      config: {
        telegram_activo: Boolean(cfg?.telegram_activo),
        telegram_token_configurado: Boolean(cfg?.telegram_bot_token),
        telegram_chat_id: cfg?.telegram_chat_id ?? '',
        notificar_nueva_emergencia: cfg?.notificar_nueva_emergencia ?? true,
        solo_alta_critica: cfg?.solo_alta_critica ?? true,
        notificar_despacho: cfg?.notificar_despacho ?? true,
        whatsapp_numero_grupo: cfg?.whatsapp_numero_grupo ?? '',
        actualizado_en: cfg?.actualizado_en ?? null,
      },
      logs: logs ?? [],
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { sesion, supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      accion?: 'guardar' | 'probar';
      telegram_activo?: boolean;
      telegram_bot_token?: string;
      telegram_chat_id?: string;
      notificar_nueva_emergencia?: boolean;
      solo_alta_critica?: boolean;
      notificar_despacho?: boolean;
      whatsapp_numero_grupo?: string;
    };

    if (body.accion === 'probar') {
      const res = await probarTelegramConfig(sesion.id);
      if (!res.ok) throw new HttpError(400, res.mensaje);
      return NextResponse.json({ ok: true, mensaje: res.mensaje });
    }

    const { error } = await supabase.rpc('rpc_guardar_notificacion_config', {
      p_telegram_activo: Boolean(body.telegram_activo),
      p_telegram_bot_token: body.telegram_bot_token ?? null,
      p_telegram_chat_id: body.telegram_chat_id ?? null,
      p_notificar_nueva_emergencia: body.notificar_nueva_emergencia !== false,
      p_solo_alta_critica: body.solo_alta_critica !== false,
      p_notificar_despacho: body.notificar_despacho !== false,
      p_whatsapp_numero_grupo: body.whatsapp_numero_grupo ?? null,
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: 'Configuración de notificaciones operativas guardada correctamente.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

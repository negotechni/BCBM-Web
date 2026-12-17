import { PRIORIDAD_LABELS } from '@/lib/domain/constants';
import { textoFichaWhatsapp } from '@/lib/domain/cabina-helpers';
import type { PrioridadEmergencia } from '@/lib/domain/types';
import { createServiceRoleClient } from '@/lib/supabase/server';

interface NotifConfigRow {
  telegram_activo: boolean;
  telegram_bot_token: string | null;
  telegram_chat_id: string | null;
  notificar_nueva_emergencia: boolean;
  solo_alta_critica: boolean;
  notificar_despacho: boolean;
  whatsapp_numero_grupo: string | null;
}

async function leerConfig(): Promise<NotifConfigRow | null> {
  const admin = createServiceRoleClient();
  const { data } = await admin
    .from('notificacion_config')
    .select(
      'telegram_activo, telegram_bot_token, telegram_chat_id, notificar_nueva_emergencia, solo_alta_critica, notificar_despacho, whatsapp_numero_grupo',
    )
    .eq('id', 1)
    .maybeSingle();
  return (data as NotifConfigRow | null) ?? null;
}

async function registrarLog(params: {
  evento: string;
  destinatario: string | null;
  resumen: string;
  estado: 'ENVIADO' | 'ERROR' | 'OMITIDO';
  detalleError?: string | null;
  usuarioId?: number | null;
}) {
  try {
    const admin = createServiceRoleClient();
    await admin.from('notificacion_log').insert({
      canal: 'TELEGRAM',
      evento: params.evento,
      destinatario: params.destinatario,
      resumen: params.resumen.slice(0, 200),
      estado: params.estado,
      detalle_error: params.detalleError ?? null,
      registrado_por: params.usuarioId ?? null,
    });
  } catch {
    // Nunca interrumpir flujo operativo por fallo de bitácora
  }
}

export async function enviarMensajeTelegramDirecto(params: {
  token: string;
  chatId: string;
  texto: string;
}): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`https://api.telegram.org/bot${params.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.texto,
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = await res.text();
      return { ok: false, error: `Telegram HTTP ${res.status}: ${errBody.slice(0, 180)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Tiempo agotado al conectar con Telegram.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probarTelegramConfig(usuarioId: number): Promise<{ ok: boolean; mensaje: string }> {
  const cfg = await leerConfig();
  if (!cfg || !cfg.telegram_bot_token || !cfg.telegram_chat_id) {
    return {
      ok: false,
      mensaje: 'Configura primero el Bot Token y el Chat ID de Telegram antes de enviar una prueba.',
    };
  }

  const texto = [
    'BCBM SYSTEMS — PRUEBA DE NOTIFICACIÓN OPERATIVA',
    'Conexión verificada correctamente desde la Cabina de Despacho (Managua).',
    'Las alertas de emergencias y despachos llegarán a este canal.',
  ].join('\n');

  const res = await enviarMensajeTelegramDirecto({
    token: cfg.telegram_bot_token,
    chatId: cfg.telegram_chat_id,
    texto,
  });

  await registrarLog({
    evento: 'PRUEBA_MANUAL',
    destinatario: cfg.telegram_chat_id,
    resumen: 'Prueba manual de conexión con bot de Telegram',
    estado: res.ok ? 'ENVIADO' : 'ERROR',
    detalleError: res.error ?? null,
    usuarioId,
  });

  return res.ok
    ? { ok: true, mensaje: 'Mensaje de prueba enviado correctamente a Telegram.' }
    : { ok: false, mensaje: res.error || 'No se pudo enviar el mensaje a Telegram.' };
}

/** Envía alerta operativa a Telegram al registrar una nueva emergencia (no bloqueante). */
export async function notificarNuevaEmergencia(emergenciaId: number, usuarioId: number): Promise<void> {
  try {
    const cfg = await leerConfig();
    if (!cfg || !cfg.telegram_activo || !cfg.notificar_nueva_emergencia) return;
    if (!cfg.telegram_bot_token || !cfg.telegram_chat_id) return;

    const admin = createServiceRoleClient();
    const { data: em } = await admin
      .from('emergencia')
      .select(
        'id, numero_acta, direccion, prioridad, escuadra, latitud, longitud, tipo:tipo_id(nombre)',
      )
      .eq('id', emergenciaId)
      .maybeSingle();
    if (!em) return;

    const prio = (em.prioridad as PrioridadEmergencia | null) ?? null;
    if (cfg.solo_alta_critica && prio !== 'CRITICA' && prio !== 'ALTA') {
      return;
    }

    const t = Array.isArray(em.tipo) ? em.tipo[0] : em.tipo;
    const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`;
    const texto = textoFichaWhatsapp({
      acta: actaTxt,
      tipo: t?.nombre ?? 'Sin clasificar',
      prioridad: prio,
      direccion: em.direccion,
      escuadra: em.escuadra,
      latitud: em.latitud,
      longitud: em.longitud,
    });

    const res = await enviarMensajeTelegramDirecto({
      token: cfg.telegram_bot_token,
      chatId: cfg.telegram_chat_id,
      texto,
    });

    await registrarLog({
      evento: 'NUEVA_EMERGENCIA',
      destinatario: cfg.telegram_chat_id,
      resumen: `${actaTxt} · ${t?.nombre ?? 'Emergencia'}${prio ? ` (${PRIORIDAD_LABELS[prio]})` : ''}`,
      estado: res.ok ? 'ENVIADO' : 'ERROR',
      detalleError: res.error ?? null,
      usuarioId,
    });
  } catch {
    // Nunca afectar el guardado de la emergencia
  }
}

/** Envía alerta operativa a Telegram al despachar una unidad a emergencia (no bloqueante). */
export async function notificarDespachoUnidad(salidaId: number, usuarioId: number): Promise<void> {
  try {
    const cfg = await leerConfig();
    if (!cfg || !cfg.telegram_activo || !cfg.notificar_despacho) return;
    if (!cfg.telegram_bot_token || !cfg.telegram_chat_id) return;

    const admin = createServiceRoleClient();
    const { data: sal } = await admin
      .from('salida_unidad')
      .select(
        `id, salida,
         unidad:unidad_id(codigo, tipo),
         operador:operador_id(nombre, apellido),
         emergencia:emergencia_id(id, numero_acta, direccion, prioridad, escuadra, latitud, longitud, tipo:tipo_id(nombre))`,
      )
      .eq('id', salidaId)
      .maybeSingle();
    if (!sal || !sal.emergencia) return;

    const em = Array.isArray(sal.emergencia) ? sal.emergencia[0] : sal.emergencia;
    const un = Array.isArray(sal.unidad) ? sal.unidad[0] : sal.unidad;
    const op = Array.isArray(sal.operador) ? sal.operador[0] : sal.operador;
    const t = Array.isArray(em.tipo) ? em.tipo[0] : em.tipo;

    const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`;
    const textoBase = textoFichaWhatsapp({
      acta: `DESPACHO ${un?.codigo ?? ''} → ${actaTxt}`,
      tipo: t?.nombre ?? 'Sin clasificar',
      prioridad: (em.prioridad as PrioridadEmergencia | null) ?? null,
      direccion: em.direccion,
      escuadra: em.escuadra,
      unidades: un?.codigo ? [`${un.codigo} (Op. ${op ? `${op.nombre} ${op.apellido}` : '—'})`] : [],
      latitud: em.latitud,
      longitud: em.longitud,
    });

    const res = await enviarMensajeTelegramDirecto({
      token: cfg.telegram_bot_token,
      chatId: cfg.telegram_chat_id,
      texto: textoBase,
    });

    await registrarLog({
      evento: 'DESPACHO_UNIDAD',
      destinatario: cfg.telegram_chat_id,
      resumen: `Despacho ${un?.codigo ?? 'Unidad'} hacia ${actaTxt}`,
      estado: res.ok ? 'ENVIADO' : 'ERROR',
      detalleError: res.error ?? null,
      usuarioId,
    });
  } catch {
    // Nunca afectar el despacho operativo
  }
}

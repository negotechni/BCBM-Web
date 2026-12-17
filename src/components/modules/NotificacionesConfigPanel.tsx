'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellRing, Loader2, RefreshCw, Save, Send } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { formatearFechaHora } from '@/lib/domain/datetime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

interface NotifConfig {
  telegram_activo: boolean;
  telegram_token_configurado: boolean;
  telegram_chat_id: string;
  notificar_nueva_emergencia: boolean;
  solo_alta_critica: boolean;
  notificar_despacho: boolean;
  whatsapp_numero_grupo: string;
  actualizado_en: string | null;
}

interface NotifLog {
  id: number;
  fecha_hora: string;
  canal: string;
  evento: string;
  destinatario: string | null;
  resumen: string;
  estado: 'ENVIADO' | 'ERROR' | 'OMITIDO';
  detalle_error: string | null;
}

export function NotificacionesConfigPanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [activo, setActivo] = useState(false);
  const [tokenGuardado, setTokenGuardado] = useState(false);
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [notifEmerg, setNotifEmerg] = useState(true);
  const [soloAlta, setSoloAlta] = useState(true);
  const [notifDesp, setNotifDesp] = useState(true);
  const [whatsappNum, setWhatsappNum] = useState('');
  const [logs, setLogs] = useState<NotifLog[]>([]);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ config: NotifConfig; logs: NotifLog[] }>('/api/notificaciones');
      setActivo(res.config.telegram_activo);
      setTokenGuardado(res.config.telegram_token_configurado);
      setChatId(res.config.telegram_chat_id);
      setNotifEmerg(res.config.notificar_nueva_emergencia);
      setSoloAlta(res.config.solo_alta_critica);
      setNotifDesp(res.config.notificar_despacho);
      setWhatsappNum(res.config.whatsapp_numero_grupo);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la configuración.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/notificaciones', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'guardar',
          telegram_activo: activo,
          telegram_bot_token: botToken.trim() || null,
          telegram_chat_id: chatId.trim() || null,
          notificar_nueva_emergencia: notifEmerg,
          solo_alta_critica: soloAlta,
          notificar_despacho: notifDesp,
          whatsapp_numero_grupo: whatsappNum.trim() || null,
        }),
      });
      setBotToken('');
      setOkMsg(res.mensaje);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  }

  async function probarTelegram() {
    if (testing) return;
    setTesting(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/notificaciones', {
        method: 'POST',
        body: JSON.stringify({ accion: 'probar' }),
      });
      setOkMsg(res.mensaje);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la prueba.');
      await cargar();
    } finally {
      setTesting(false);
    }
  }

  if (loading) {
    return (
      <div className="bcbm-card py-12 text-center text-sm text-[#697580]">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.05fr_1.15fr]">
      <form onSubmit={guardar} className="bcbm-card h-fit space-y-4 p-5">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 text-[#b8242c]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#20282f]">
              Notificaciones operativas (Telegram / WhatsApp)
            </h2>
            <p className="text-xs text-[#697580]">
              Envía fichas automáticas con dirección y enlaces GPS al grupo operativo o jefatura.
            </p>
          </div>
        </div>

        <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
        <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#e0e5e9] bg-[#fafbfc] p-3 text-sm font-bold text-[#20282f]">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            className="h-4 w-4 accent-[#b8242c]"
          />
          <span>Activar envío automático por Bot de Telegram</span>
        </label>

        <div className="space-y-3">
          <div>
            <label htmlFor="nt-token" className="bcbm-label">
              Telegram Bot Token {tokenGuardado && <span className="text-[#1f6b40]">(Configurado ✓)</span>}
            </label>
            <input
              id="nt-token"
              type="password"
              autoComplete="off"
              className="bcbm-input font-mono text-xs"
              placeholder={
                tokenGuardado
                  ? 'Dejar vacío para conservar el token actual o pegar uno nuevo…'
                  : 'Ej. 123456789:AAH...'
              }
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-[#697580]">
              El token se guarda solo en el servidor y nunca se expone al navegador.
            </p>
          </div>

          <div>
            <label htmlFor="nt-chat" className="bcbm-label">
              Chat ID del grupo o canal de Telegram
            </label>
            <input
              id="nt-chat"
              className="bcbm-input font-mono text-xs"
              placeholder="Ej. -1001234567890"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3 text-xs">
            <div className="font-bold text-[#34414c]">Eventos que disparan notificación</div>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={notifEmerg}
                onChange={(e) => setNotifEmerg(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#b8242c]"
              />
              <span>Al registrar una nueva emergencia</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 pl-5">
              <input
                type="checkbox"
                checked={soloAlta}
                disabled={!notifEmerg}
                onChange={(e) => setSoloAlta(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#b8242c]"
              />
              <span>Solo prioridades Alta y Crítica</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={notifDesp}
                onChange={(e) => setNotifDesp(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#b8242c]"
              />
              <span>Al despachar una unidad o refuerzo a emergencia</span>
            </label>
          </div>

          <div>
            <label htmlFor="nt-wa" className="bcbm-label">
              Número WhatsApp de jefatura (opcional, con código país 505)
            </label>
            <input
              id="nt-wa"
              className="bcbm-input text-xs"
              placeholder="Ej. 50588880000"
              value={whatsappNum}
              onChange={(e) => setWhatsappNum(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Guardar configuración</span>
          </button>
          <button
            type="button"
            disabled={testing || !tokenGuardado || !chatId}
            onClick={() => void probarTelegram()}
            className="bcbm-btn bcbm-btn-secondary"
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Enviar prueba a Telegram</span>
          </button>
        </div>
      </form>

      {/* Bitácora de entregas */}
      <div className="bcbm-card space-y-3 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-[#20282f]">
              Bitácora de envíos recientes
            </h3>
            <p className="text-xs text-[#697580]">Últimas 40 alertas enviadas por Telegram.</p>
          </div>
          <button type="button" onClick={() => void cargar()} className="bcbm-btn bcbm-btn-secondary text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#697580]">
            Aún no se han enviado notificaciones automáticas.
          </p>
        ) : (
          <div className="divide-y divide-[#edf0f3] max-h-[420px] overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="space-y-1 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge
                      label={l.estado}
                      tone={l.estado === 'ENVIADO' ? 'ok' : l.estado === 'ERROR' ? 'danger' : 'neutral'}
                    />
                    <span className="font-semibold text-[#34414c]">{l.evento}</span>
                  </div>
                  <span className="text-[11px] text-[#697580]">
                    {formatearFechaHora(l.fecha_hora, '—', false)}
                  </span>
                </div>
                <div className="text-[#20282f]">{l.resumen}</div>
                {l.detalle_error && (
                  <div className="rounded bg-[#fff4f4] px-2 py-1 text-[11px] text-[#ab252d]">
                    {l.detalle_error}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

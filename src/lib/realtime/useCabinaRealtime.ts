'use client';

import { useEffect, useRef, useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export type TablaRealtime =
  | 'emergencia'
  | 'salida_unidad'
  | 'unidad'
  | 'bombero'
  | 'turno_guardia'
  | 'turno_asistencia'
  | 'hidrante'
  | 'libro_novedad'
  | 'relevo_turno'
  | 'bitacora_unidad'
  | 'unidad_ubicacion';

export type EstadoRealtime = 'CONECTADO' | 'CONECTANDO' | 'DESCONECTADO';

export interface NuevaEmergenciaRealtime {
  id: number;
  numero_acta: string | null;
  direccion: string | null;
  prioridad: string | null;
  escuadra: string | null;
}

const SOUND_KEY = 'bcbm_sonido_silenciado';

export function sonidoEstaSilenciado(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(SOUND_KEY) === '1';
}

export function guardarSonidoSilenciado(silenciado: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SOUND_KEY, silenciado ? '1' : '0');
}

/**
 * Reproduce un tono claro de alerta de cabina usando Web Audio API (sin archivos externos).
 * - critica: triple tono urgente (880Hz -> 1175Hz -> 880Hz)
 * - alta: doble tono firme (784Hz -> 988Hz)
 * - info: pulso breve (660Hz)
 */
export function reproducirAlertaCabina(
  nivel: 'critica' | 'alta' | 'info' = 'alta',
  ignorarSilencio = false,
): void {
  if (typeof window === 'undefined') return;
  if (!ignorarSilencio && sonidoEstaSilenciado()) return;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const secuencia =
      nivel === 'critica'
        ? [
            { freq: 880, start: 0, dur: 0.16 },
            { freq: 1175, start: 0.2, dur: 0.16 },
            { freq: 880, start: 0.4, dur: 0.18 },
            { freq: 1175, start: 0.62, dur: 0.24 },
          ]
        : nivel === 'alta'
          ? [
              { freq: 784, start: 0, dur: 0.16 },
              { freq: 988, start: 0.22, dur: 0.22 },
            ]
          : [{ freq: 660, start: 0, dur: 0.14 }];

    for (const nota of secuencia) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = nivel === 'critica' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(nota.freq, now + nota.start);
      gain.gain.setValueAtTime(0.001, now + nota.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + nota.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + nota.start + nota.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + nota.start);
      osc.stop(now + nota.start + nota.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1200);
  } catch {
    // El navegador puede bloquear audio hasta que exista una interacción del usuario
  }
}

/**
 * Suscribe una vista operativa de cabina a cambios en vivo de Supabase Realtime,
 * aplicando debounce para agrupar transacciones RPC multi-tabla en una sola recarga.
 */
export function useCabinaRealtime({
  tablas,
  enabled = true,
  debounceMs = 350,
  onChange,
  onNuevaEmergencia,
}: {
  tablas: TablaRealtime[];
  enabled?: boolean;
  debounceMs?: number;
  onChange?: (tabla: TablaRealtime) => void;
  onNuevaEmergencia?: (em: NuevaEmergenciaRealtime) => void;
}): EstadoRealtime {
  const [estado, setEstado] = useState<EstadoRealtime>(enabled ? 'CONECTANDO' : 'DESCONECTADO');
  const onChangeRef = useRef(onChange);
  const onNuevaRef = useRef(onNuevaEmergencia);
  const timerRef = useRef<number | null>(null);
  const tablasKey = tablas.join(',');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onNuevaRef.current = onNuevaEmergencia;
  }, [onNuevaEmergencia]);

  useEffect(() => {
    if (!enabled || tablas.length === 0) {
      setEstado('DESCONECTADO');
      return;
    }

    let supabase;
    try {
      supabase = createBrowserSupabaseClient();
    } catch {
      setEstado('DESCONECTADO');
      return;
    }

    setEstado('CONECTANDO');
    const channelName = `bcbm-cabina-${tablasKey}-${Math.random().toString(36).slice(2, 8)}`;
    let channel = supabase.channel(channelName);

    const disparar = (tabla: TablaRealtime) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onChangeRef.current?.(tabla);
      }, debounceMs);
    };

    for (const tabla of tablas) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tabla },
        (payload) => {
          if (tabla === 'emergencia' && payload.eventType === 'INSERT' && payload.new) {
            const row = payload.new as Record<string, unknown>;
            onNuevaRef.current?.({
              id: Number(row.id ?? 0),
              numero_acta: (row.numero_acta as string | null) ?? null,
              direccion: (row.direccion as string | null) ?? null,
              prioridad: (row.prioridad as string | null) ?? null,
              escuadra: (row.escuadra as string | null) ?? null,
            });
          }
          disparar(tabla);
        },
      );
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setEstado('CONECTADO');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setEstado('DESCONECTADO');
      }
    });

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        onChangeRef.current?.(tablas[0]);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, debounceMs, tablasKey]);

  return estado;
}

/** Reloj reactivo para cronómetros en vivo (actualiza cada `intervalMs`, default 1s). */
export function useLiveTick(enabled = true, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, intervalMs]);
  return now;
}

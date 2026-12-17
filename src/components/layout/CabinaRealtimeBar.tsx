'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Monitor, Volume2, VolumeX, Wifi, WifiOff, X } from 'lucide-react';
import {
  guardarSonidoSilenciado,
  reproducirAlertaCabina,
  sonidoEstaSilenciado,
  useCabinaRealtime,
  type NuevaEmergenciaRealtime,
} from '@/lib/realtime/useCabinaRealtime';

export function CabinaRealtimeControls() {
  const [silenciado, setSilenciado] = useState(false);
  const [permisoNotif, setPermisoNotif] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [alerta, setAlerta] = useState<NuevaEmergenciaRealtime | null>(null);

  useEffect(() => {
    setSilenciado(sonidoEstaSilenciado());
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermisoNotif(window.Notification.permission);
    } else {
      setPermisoNotif('unsupported');
    }
  }, []);

  const estado = useCabinaRealtime({
    tablas: ['emergencia'],
    onNuevaEmergencia: (em) => {
      const prio = (em.prioridad ?? '').toUpperCase();
      if (prio === 'CRITICA' || prio === 'ALTA') {
        setAlerta(em);
        reproducirAlertaCabina(prio === 'CRITICA' ? 'critica' : 'alta');
        if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
          try {
            const titulo = `BCBM · Emergencia ${prio} (${em.numero_acta ? `Acta ${em.numero_acta}` : `#${em.id}`})`;
            const notif = new window.Notification(titulo, {
              body: `${em.direccion || 'Sin dirección'}${em.escuadra ? ` · Escuadra ${em.escuadra}` : ''}`,
              icon: '/images/logo-bcbm.png',
              tag: `bcbm-em-${em.id}`,
            });
            notif.onclick = () => {
              window.focus();
              notif.close();
            };
          } catch {
            // Navegador móvil sin Notification constructor directo
          }
        }
      }
    },
  });

  async function activarNotificacionesEscritorio() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await window.Notification.requestPermission();
      setPermisoNotif(res);
      if (res === 'granted') {
        new window.Notification('BCBM Cabina · Alertas activadas', {
          body: 'Recibirás avisos inmediatos ante emergencias Alta o Crítica.',
          icon: '/images/logo-bcbm.png',
        });
      }
    } catch {
      // noop
    }
  }

  function toggleSonido() {
    const nuevo = !silenciado;
    setSilenciado(nuevo);
    guardarSonidoSilenciado(nuevo);
    if (!nuevo) {
      reproducirAlertaCabina('info', true);
    }
  }

  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <span
          title={
            estado === 'CONECTADO'
              ? 'Sincronización en tiempo real activa con cabina'
              : estado === 'CONECTANDO'
                ? 'Conectando canal en tiempo real…'
                : 'Canal en tiempo real pausado (se actualizará al reconectar)'
          }
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            estado === 'CONECTADO'
              ? 'border-[#bde0cb] bg-[#eaf7ef] text-[#1f6b40]'
              : estado === 'CONECTANDO'
                ? 'border-[#e9d59e] bg-[#fff8e4] text-[#8a6113]'
                : 'border-[#e2e7eb] bg-[#f5f7f9] text-[#697580]'
          }`}
        >
          {estado === 'CONECTADO' ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2a9457] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#227a48]" />
              </span>
              <span className="hidden sm:inline">En vivo</span>
            </>
          ) : estado === 'CONECTANDO' ? (
            <>
              <Wifi className="h-3 w-3 animate-pulse" />
              <span className="hidden sm:inline">Conectando…</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">Sin enlace</span>
            </>
          )}
        </span>

        <button
          type="button"
          onClick={toggleSonido}
          title={silenciado ? 'Activar alerta sonora de cabina' : 'Silenciar alerta sonora de cabina'}
          aria-label={silenciado ? 'Activar sonido de alertas' : 'Silenciar sonido de alertas'}
          className="bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
        >
          {silenciado ? (
            <VolumeX className="h-3.5 w-3.5 text-[#89949e]" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[#b8242c]" />
          )}
          <span className="hidden xl:inline">{silenciado ? 'Silenciado' : 'Sonido'}</span>
        </button>

        {permisoNotif !== 'unsupported' && (
          <button
            type="button"
            onClick={() => void activarNotificacionesEscritorio()}
            disabled={permisoNotif === 'denied'}
            title={
              permisoNotif === 'granted'
                ? 'Notificaciones de escritorio activas'
                : permisoNotif === 'denied'
                  ? 'Notificaciones bloqueadas en el navegador'
                  : 'Activar notificaciones push de escritorio'
            }
            aria-label={
              permisoNotif === 'granted'
                ? 'Notificaciones activas'
                : 'Activar notificaciones de escritorio'
            }
            className="hidden sm:inline-flex bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
          >
            {permisoNotif === 'granted' ? (
              <Bell className="h-3.5 w-3.5 text-[#1f6b40]" />
            ) : (
              <BellOff className="h-3.5 w-3.5 text-[#89949e]" />
            )}
            <span className="hidden 2xl:inline">
              {permisoNotif === 'granted' ? 'Avisos ON' : 'Avisos'}
            </span>
          </button>
        )}

        <Link
          href="/pantalla"
          title="Abrir modo Pantalla de Estación (TV en vivo)"
          className="hidden sm:inline-flex bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
        >
          <Monitor className="h-3.5 w-3.5 text-[#651a21]" />
          <span className="hidden xl:inline">Pantalla TV</span>
        </Link>
      </div>

      {/* Banner flotante de alerta para emergencias ALTA / CRÍTICA en tiempo real */}
      {alerta && (
        <div
          role="alert"
          className="fixed left-3 right-3 sm:left-auto sm:right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 sm:w-[min(92vw,420px)] rounded-xl border-2 border-[#b8242c] bg-[#651a21] p-4 text-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#b8242c] text-white">
                <BellRing className="h-4 w-4 animate-bounce" />
              </span>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#edc773]">
                  NUEVA EMERGENCIA · PRIORIDAD {alerta.prioridad}
                </div>
                <div className="mt-0.5 font-display text-base font-bold">
                  {alerta.numero_acta ? `Acta ${alerta.numero_acta}` : `Emergencia #${alerta.id}`}
                </div>
                <p className="mt-0.5 text-xs text-[#f2dfe1]">
                  {alerta.direccion || 'Sin dirección especificada'}
                  {alerta.escuadra ? ` · Escuadra ${alerta.escuadra}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlerta(null)}
              aria-label="Cerrar alerta"
              className="rounded-md p-1 text-[#e0bfc2] hover:bg-[#7a2b32] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/emergencias"
              onClick={() => setAlerta(null)}
              className="rounded-md bg-white px-3 py-1.5 text-xs font-bold text-[#651a21] hover:bg-[#f2dfe1]"
            >
              Ver en Emergencias
            </Link>
            <Link
              href="/despacho"
              onClick={() => setAlerta(null)}
              className="rounded-md border border-[#e3b447] bg-[#8e333b] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7a2b32]"
            >
              Ir a Despacho
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

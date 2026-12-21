'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Compass,
  Copy,
  Gauge,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  Power,
  Radio,
  RefreshCw,
  Satellite,
  Send,
  ShieldAlert,
  Smartphone,
  Square,
  Truck,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { segundosDesdeManagua } from '@/lib/domain/cabina-helpers';
import { BCBM_ESTACION_CENTRAL, ESTADO_UNIDAD_LABELS } from '@/lib/domain/constants';
import { formatearFechaHora } from '@/lib/domain/datetime';
import type { Rol, UnidadRow, UnidadUbicacionLive } from '@/lib/domain/types';
import { useCabinaRealtime, useLiveTick } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface BatteryManagerLike {
  level: number;
}

const MIN_PING_MS = 5000;

function haversineMetros(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function textoHaceSegundos(segs: number): string {
  if (segs < 10) return 'ahora mismo';
  if (segs < 60) return `hace ${segs} s`;
  const mins = Math.floor(segs / 60);
  if (mins < 60) return `hace ${mins} min`;
  return `hace ${Math.floor(mins / 60)} h`;
}

export function RastreoGpsView({ rol }: { rol: Rol }) {
  const [unidades, setUnidades] = useState<UnidadRow[]>([]);
  const [ubicaciones, setUbicaciones] = useState<UnidadUbicacionLive[]>([]);
  const [activasIds, setActivasIds] = useState<number[]>([]);
  const [unidadId, setUnidadId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Estado de transmisión local
  const [transmitiendo, setTransmitiendo] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [wakeLockActivo, setWakeLockActivo] = useState(false);
  const [ultimaLectura, setUltimaLectura] = useState<{
    lat: number;
    lon: number;
    velocidadKmh: number | null;
    precisionM: number | null;
    rumbo: number | null;
    bateriaPct: number | null;
    enviadoEn: string;
  } | null>(null);
  const [pingsEnviados, setPingsEnviados] = useState(0);

  // Opción B: Configuración Traccar Client (solo ADMIN ve/edita el token)
  const [traccarCfg, setTraccarCfg] = useState<{
    traccar_activo: boolean;
    traccar_token: string;
    actualizado_en: string | null;
  } | null>(null);
  const [traccarBusy, setTraccarBusy] = useState(false);
  const [copiadoUrl, setCopiadoUrl] = useState(false);
  const [origin, setOrigin] = useState('https://bcbm-web.vercel.app');

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const ultimoEnvioMsRef = useRef<number>(0);
  const ultimaCoordRef = useRef<{ lat: number; lon: number } | null>(null);
  const unidadActivaRef = useRef<number | null>(null);
  const enviandoPingRef = useRef(false);

  const ahoraMs = useLiveTick(true, 5000);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    try {
      const res = await apiFetch<{
        unidades: UnidadRow[];
        ubicaciones: UnidadUbicacionLive[];
        unidadSugeridaId: number | null;
        salidasActivasUnidadIds: number[];
      }>('/api/gps');
      setUnidades(res.unidades);
      setUbicaciones(res.ubicaciones);
      setActivasIds(res.salidasActivasUnidadIds);
      setUnidadId((prev) => {
        if (prev) return prev;
        if (res.unidadSugeridaId) return String(res.unidadSugeridaId);
        if (res.salidasActivasUnidadIds[0]) return String(res.salidasActivasUnidadIds[0]);
        if (res.unidades[0]) return String(res.unidades[0].id);
        return '';
      });
    } catch (err) {
      if (!silencioso) {
        setError(err instanceof Error ? err.message : 'No se pudieron cargar las unidades.');
      }
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    if (rol === 'ADMIN') {
      void apiFetch<{
        traccar_activo: boolean;
        traccar_token: string;
        actualizado_en: string | null;
      }>('/api/gps/config')
        .then(setTraccarCfg)
        .catch(() => undefined);
    }
  }, [cargar, rol]);

  useCabinaRealtime({
    tablas: ['unidad_ubicacion', 'unidad'],
    onChange: () => void cargar(true),
  });

  const activarWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock?.request) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        setWakeLockActivo(true);
      }
    } catch {
      setWakeLockActivo(false);
    }
  }, []);

  const liberarWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        await wakeLockRef.current.release();
      }
    } catch {
      // noop
    } finally {
      wakeLockRef.current = null;
      setWakeLockActivo(false);
    }
  }, []);

  const leerBateria = useCallback(async (): Promise<number | null> => {
    try {
      const nav = navigator as unknown as {
        getBattery?: () => Promise<BatteryManagerLike>;
      };
      if (!nav.getBattery) return null;
      const bat = await nav.getBattery();
      return Math.round(bat.level * 100);
    } catch {
      return null;
    }
  }, []);

  const enviarPosicion = useCallback(
    async (pos: GeolocationPosition, forzar = false) => {
      const uid = unidadActivaRef.current;
      if (!uid || enviandoPingRef.current) return;

      const ahora = Date.now();
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lon = Number(pos.coords.longitude.toFixed(6));

      if (!forzar && ultimoEnvioMsRef.current > 0) {
        const dt = ahora - ultimoEnvioMsRef.current;
        const prev = ultimaCoordRef.current;
        const dist = prev ? haversineMetros(prev.lat, prev.lon, lat, lon) : 999;
        if (dt < MIN_PING_MS && dist < 12) return;
      }

      const velMs = pos.coords.speed;
      const velocidadKmh =
        velMs !== null && Number.isFinite(velMs) && velMs >= 0
          ? Number((velMs * 3.6).toFixed(1))
          : null;
      const rumbo =
        pos.coords.heading !== null &&
        Number.isFinite(pos.coords.heading) &&
        pos.coords.heading >= 0
          ? Number(pos.coords.heading.toFixed(1))
          : null;
      const precisionM =
        pos.coords.accuracy !== null && Number.isFinite(pos.coords.accuracy)
          ? Number(pos.coords.accuracy.toFixed(1))
          : null;
      const bateriaPct = await leerBateria();

      enviandoPingRef.current = true;
      try {
        await apiFetch('/api/gps', {
          method: 'POST',
          body: JSON.stringify({
            unidad_id: uid,
            latitud: lat,
            longitud: lon,
            velocidad_kmh: velocidadKmh,
            rumbo,
            precision_m: precisionM,
            bateria_pct: bateriaPct,
          }),
        });
        ultimoEnvioMsRef.current = Date.now();
        ultimaCoordRef.current = { lat, lon };
        setPingsEnviados((c) => c + 1);
        setUltimaLectura({
          lat,
          lon,
          velocidadKmh,
          precisionM,
          rumbo,
          bateriaPct,
          enviadoEn: new Date().toLocaleTimeString('es-NI', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        });
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al enviar coordenadas GPS.');
      } finally {
        enviandoPingRef.current = false;
      }
    },
    [leerBateria],
  );

  const detenerTransmision = useCallback(
    async (silencioso = false) => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      await liberarWakeLock();
      const uid = unidadActivaRef.current;
      unidadActivaRef.current = null;
      setTransmitiendo(false);
      setIniciando(false);

      if (uid) {
        try {
          await apiFetch(`/api/gps?unidadId=${uid}`, { method: 'DELETE' });
          if (!silencioso) {
            setOkMsg('Transmisión GPS detenida correctamente.');
          }
          await cargar(true);
        } catch {
          // noop
        }
      }
    },
    [cargar, liberarWakeLock],
  );

  // Re-adquirir Wake Lock al volver a la pestaña mientras transmite
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && unidadActivaRef.current) {
        void activarWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activarWakeLock]);

  // Limpiar watchPosition y wakeLock al desmontar componente
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        void wakeLockRef.current.release().catch(() => undefined);
      }
    };
  }, []);

  function iniciarTransmision() {
    setError(null);
    setOkMsg(null);

    const uid = Number(unidadId);
    if (!Number.isInteger(uid) || uid <= 0) {
      setError('Selecciona primero la unidad que vas a rastrear.');
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setError('Este navegador o dispositivo no soporta geolocalización GPS.');
      return;
    }

    setIniciando(true);
    setPingsEnviados(0);
    ultimoEnvioMsRef.current = 0;
    ultimaCoordRef.current = null;
    unidadActivaRef.current = uid;

    void activarWakeLock();

    const wid = navigator.geolocation.watchPosition(
      (pos) => {
        setIniciando(false);
        setTransmitiendo(true);
        void enviarPosicion(pos, ultimoEnvioMsRef.current === 0);
      },
      (geoErr) => {
        setIniciando(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            'Permiso de ubicación denegado. Activa el permiso de Ubicación para este sitio en los ajustes de tu navegador.',
          );
          void detenerTransmision(true);
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          setError('No se pudo obtener señal GPS. Verifica que el GPS del teléfono esté encendido.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setError('Esperando señal satelital GPS… sal a cielo abierto o verifica la ubicación.');
        } else {
          setError('Error al leer la ubicación GPS del dispositivo.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      },
    );
    watchIdRef.current = wid;
  }

  async function detenerUnidadRemota(uid: number, codigo: string) {
    try {
      if (unidadActivaRef.current === uid) {
        await detenerTransmision();
        return;
      }
      await apiFetch(`/api/gps?unidadId=${uid}`, { method: 'DELETE' });
      setOkMsg(`Señal GPS de ${codigo} marcada como detenida.`);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo detener la señal.');
    }
  }

  async function actualizarTraccar(opts: { traccar_activo?: boolean; rotar_token?: boolean }) {
    if (traccarBusy) return;
    if (
      opts.rotar_token &&
      !window.confirm(
        '¿Regenerar el token secreto de Traccar? Los teléfonos que ya tienen Traccar Client deberán actualizar la URL del servidor.',
      )
    ) {
      return;
    }
    setTraccarBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        mensaje: string;
        traccar_activo: boolean;
        traccar_token: string;
        actualizado_en: string | null;
      }>('/api/gps/config', {
        method: 'POST',
        body: JSON.stringify(opts),
      });
      setTraccarCfg({
        traccar_activo: res.traccar_activo,
        traccar_token: res.traccar_token,
        actualizado_en: res.actualizado_en,
      });
      setOkMsg(res.mensaje);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la configuración Traccar.');
    } finally {
      setTraccarBusy(false);
    }
  }

  async function probarPingTraccar() {
    if (!traccarCfg?.traccar_token || traccarBusy) return;
    const codigo = unidadSeleccionada?.codigo || unidades[0]?.codigo;
    if (!codigo) {
      setError('Selecciona una unidad para enviar el ping de prueba.');
      return;
    }
    setTraccarBusy(true);
    setError(null);
    try {
      const url = `/api/gps/traccar?token=${encodeURIComponent(traccarCfg.traccar_token)}&id=${encodeURIComponent(codigo)}&lat=${BCBM_ESTACION_CENTRAL.latitud}&lon=${BCBM_ESTACION_CENTRAL.longitud}&speed=0&accuracy=10&batt=100`;
      const res = await fetch(url);
      const data = (await res.json()) as { ok?: boolean; error?: string; unidad?: string };
      if (!res.ok) throw new Error(data.error || 'Error en prueba de Traccar.');
      setOkMsg(`Ping de prueba Traccar recibido para ${data.unidad ?? codigo}. Ya aparece en el mapa.`);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo probar el endpoint Traccar.');
    } finally {
      setTraccarBusy(false);
    }
  }

  async function copiarUrlTraccar() {
    if (!traccarCfg?.traccar_token) return;
    const url = `${origin}/api/gps/traccar?token=${traccarCfg.traccar_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiadoUrl(true);
      setOkMsg('URL de Traccar Client copiada al portapapeles.');
      window.setTimeout(() => setCopiadoUrl(false), 2500);
    } catch {
      setError('No se pudo copiar la URL automáticamente.');
    }
  }

  const unidadSeleccionada = useMemo(
    () => unidades.find((u) => String(u.id) === unidadId) ?? null,
    [unidades, unidadId],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
            RASTREO MÓVIL EN TIEMPO REAL
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            GPS en vivo de unidad
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Comparte la ubicación GPS de este teléfono para ver la unidad moviéndose en vivo en el
            Mapa Operativo de cabina.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(rol === 'ADMIN' || rol === 'DESPACHADOR') && (
            <Link href="/mapa" className="bcbm-btn bcbm-btn-secondary">
              <MapPin className="h-4 w-4 text-[#651a21]" />
              <span>Ver Mapa Operativo</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={loading}
            className="bcbm-btn bcbm-btn-secondary"
            aria-label="Actualizar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Panel principal de transmisión GPS */}
      <div
        className={`rounded-2xl border-2 p-5 sm:p-6 shadow-sm transition-colors ${
          transmitiendo
            ? 'border-[#1f8a52] bg-gradient-to-br from-[#0f291c] to-[#163a27] text-white'
            : 'border-[#dce2e8] bg-white text-[#20282f]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                transmitiendo
                  ? 'bg-[#1f8a52] text-white shadow-lg'
                  : 'bg-[#fff0f1] text-[#b8242c]'
              }`}
            >
              <Radio className={`h-6 w-6 ${transmitiendo ? 'animate-pulse' : ''}`} />
            </span>
            <div>
              <div
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  transmitiendo ? 'text-[#8be0ae]' : 'text-[#a6232a]'
                }`}
              >
                {transmitiendo
                  ? 'TRANSMITIENDO SEÑAL EN VIVO'
                  : iniciando
                    ? 'OBTENIENDO SEÑAL GPS…'
                    : 'LISTO PARA TRANSMITIR'}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold">
                {unidadSeleccionada
                  ? `${unidadSeleccionada.codigo} · ${unidadSeleccionada.tipo}`
                  : 'Selecciona tu unidad'}
              </h2>
            </div>
          </div>

          {transmitiendo && wakeLockActivo && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4ade80]/50 bg-[#1f8a52]/30 px-3 py-1 text-xs font-bold text-[#bbf7d0]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>Pantalla activa</span>
            </span>
          )}
        </div>

        {/* Selector de unidad */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label
              htmlFor="gps-unidad"
              className={`block text-xs font-bold mb-1.5 ${
                transmitiendo ? 'text-[#d6f5e3]' : 'text-[#42505b]'
              }`}
            >
              Unidad asignada a este teléfono
            </label>
            <select
              id="gps-unidad"
              className={`bcbm-input ${
                transmitiendo ? 'bg-[#0b1f15] border-[#2f7c50] text-white' : ''
              }`}
              value={unidadId}
              disabled={transmitiendo || iniciando || loading}
              onChange={(e) => setUnidadId(e.target.value)}
            >
              <option value="">Selecciona una unidad…</option>
              {unidades.map((u) => {
                const fuera = activasIds.includes(u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {u.codigo} — {u.tipo} ({ESTADO_UNIDAD_LABELS[u.estado]}
                    {fuera ? ' · EN SALIDA' : ''})
                  </option>
                );
              })}
            </select>
          </div>

          {!transmitiendo && !iniciando ? (
            <button
              type="button"
              onClick={iniciarTransmision}
              disabled={!unidadId || loading}
              className="bcbm-btn bcbm-btn-primary py-3 px-5 text-sm shadow-sm w-full sm:w-auto"
            >
              <Power className="h-4 w-4" />
              <span>Iniciar transmisión GPS</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void detenerTransmision()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#ff8a90] bg-[#b8242c] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#9d1b23] w-full sm:w-auto"
            >
              {iniciando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Square className="h-4 w-4 fill-current" />
              )}
              <span>{iniciando ? 'Conectando GPS… (Cancelar)' : 'Detener transmisión GPS'}</span>
            </button>
          )}
        </div>

        {/* Telemetría en vivo cuando está transmitiendo */}
        {transmitiendo && ultimaLectura && (
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8be0ae]">
                <Gauge className="h-3.5 w-3.5" /> Velocidad
              </div>
              <div className="mt-1 font-mono text-xl font-bold">
                {ultimaLectura.velocidadKmh !== null ? `${ultimaLectura.velocidadKmh} km/h` : '0 km/h'}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8be0ae]">
                <Compass className="h-3.5 w-3.5" /> Precisión
              </div>
              <div className="mt-1 font-mono text-xl font-bold">
                {ultimaLectura.precisionM !== null ? `±${Math.round(ultimaLectura.precisionM)} m` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8be0ae]">
                <Navigation className="h-3.5 w-3.5" /> Pings enviados
              </div>
              <div className="mt-1 font-mono text-xl font-bold">{pingsEnviados}</div>
              <div className="text-[10px] text-[#bfead1]">Último: {ultimaLectura.enviadoEn}</div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8be0ae]">
                <BatteryCharging className="h-3.5 w-3.5" /> Batería / GPS
              </div>
              <div className="mt-1 font-mono text-base font-bold">
                {ultimaLectura.bateriaPct !== null ? `${ultimaLectura.bateriaPct}%` : 'Activa'}
              </div>
              <div className="truncate font-mono text-[10px] text-[#bfead1]">
                {ultimaLectura.lat.toFixed(5)}, {ultimaLectura.lon.toFixed(5)}
              </div>
            </div>
          </div>
        )}

        {/* Nota operativa sobre pantalla encendida en navegador móvil */}
        <div
          className={`mt-4 flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs ${
            transmitiendo
              ? 'bg-black/25 text-[#d6f5e3]'
              : 'border border-[#e9d59e] bg-[#fffaf0] text-[#7a5410]'
          }`}
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Modo navegador (Opción A):</strong> mantén esta pantalla abierta mientras vas en
            ruta (el sistema mantiene la pantalla encendida automáticamente). Si bloqueas el teléfono
            o cambias de aplicación, iOS/Android puede pausar el GPS hasta volver a abrir la ventana.
            Al finalizar la salida, pulsa <strong>Detener transmisión GPS</strong>.
          </span>
        </div>
      </div>

      {/* Lista de unidades transmitiendo actualmente */}
      <div className="bcbm-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-2.5">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#1f8a52]" />
            <h2 className="font-display text-base font-bold text-[#20282f]">
              Unidades transmitiendo GPS ahora ({ubicaciones.length})
            </h2>
          </div>
          {(rol === 'ADMIN' || rol === 'DESPACHADOR') && (
            <Link href="/mapa" className="text-xs font-bold text-[#af2029] hover:underline">
              Abrir en Mapa Operativo →
            </Link>
          )}
        </div>

        {ubicaciones.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#697580]">
            Ninguna unidad está transmitiendo ubicación GPS en este momento. Selecciona una unidad
            arriba y pulsa <strong>Iniciar transmisión GPS</strong> para probarlo en vivo.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ubicaciones.map((u) => {
              const segs = segundosDesdeManagua(u.actualizado_en, ahoraMs);
              const reciente = segs <= 120;
              return (
                <div
                  key={u.unidad_id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    reciente ? 'border-[#bde0cb] bg-[#f4fbf7]' : 'border-[#e0e5e9] bg-[#f8f9fb]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-lg font-bold text-[#20282f]">
                          {u.unidad_codigo}
                        </span>
                        <Badge
                          label={reciente ? 'En línea' : 'Señal antigua'}
                          tone={reciente ? 'ok' : 'warning'}
                        />
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            u.fuente === 'TRACCAR'
                              ? 'bg-[#e8f0fe] text-[#1d4ed8]'
                              : 'bg-[#f3f5f7] text-[#42505b]'
                          }`}
                        >
                          {u.fuente === 'TRACCAR' ? 'Traccar 24/7' : 'PWA'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#546470]">
                        {u.unidad_tipo} · {ESTADO_UNIDAD_LABELS[u.unidad_estado]}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void detenerUnidadRemota(u.unidad_id, u.unidad_codigo)}
                      className="rounded border border-[#ebc8cc] bg-white px-2 py-1 text-[11px] font-semibold text-[#ab252d] hover:bg-[#fce8e9]"
                    >
                      Detener
                    </button>
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px] text-[#42505b]">
                    <div>
                      <strong>Velocidad:</strong>{' '}
                      {u.velocidad_kmh !== null ? `${u.velocidad_kmh} km/h` : '0 km/h'}
                      {u.precision_m !== null ? ` · ±${Math.round(u.precision_m)} m` : ''}
                      {u.bateria_pct !== null ? ` · Bat. ${u.bateria_pct}%` : ''}
                    </div>
                    <div className="font-mono text-[10px] text-[#697580]">
                      {u.latitud.toFixed(5)}, {u.longitud.toFixed(5)}
                    </div>
                    <div className="text-[10px] text-[#697580]">
                      Por <strong>{u.reportado_por_username}</strong> · {textoHaceSegundos(segs)} (
                      {formatearFechaHora(u.actualizado_en, '—', false)})
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Opción B: Rastreo 24/7 en segundo plano con Traccar Client */}
      <div className="bcbm-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf4fc] text-[#1d4ed8]">
              <Satellite className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#1d4ed8]">
                OPCIÓN B · SEGUNDO PLANO CON PANTALLA APAGADA
              </div>
              <h2 className="font-display text-lg font-bold text-[#20282f]">
                Rastreo 24/7 con app gratuita Traccar Client (Android / iPhone)
              </h2>
              <p className="text-xs text-[#697580]">
                Ideal para dejar un teléfono en la unidad transmitiendo ubicación continua incluso con
                la pantalla bloqueada o usando otras apps.
              </p>
            </div>
          </div>

          {rol === 'ADMIN' && traccarCfg && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#d8dfe5] bg-[#fafbfc] px-3 py-1.5 text-xs font-bold text-[#20282f]">
              <input
                type="checkbox"
                checked={traccarCfg.traccar_activo}
                disabled={traccarBusy}
                onChange={(e) => void actualizarTraccar({ traccar_activo: e.target.checked })}
                className="h-4 w-4 accent-[#1d4ed8]"
              />
              <span>{traccarCfg.traccar_activo ? 'Recepción activa' : 'Recepción pausada'}</span>
            </label>
          )}
        </div>

        {/* Pasos de configuración */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3">
            <div className="font-bold text-[#20282f]">1. Instala Traccar Client</div>
            <p className="mt-1 text-[#546470]">
              Descarga gratis <strong>Traccar Client</strong> desde Google Play (Android) o App Store
              (iPhone) y otorga permiso de ubicación <strong>&ldquo;Permitir siempre&rdquo;</strong>.
            </p>
          </div>
          <div className="rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3">
            <div className="font-bold text-[#20282f]">2. Identificador del dispositivo</div>
            <p className="mt-1 text-[#546470]">
              Escribe exactamente el código de la unidad en{' '}
              <em>Identificador de dispositivo</em>: por ejemplo{' '}
              <strong className="font-mono text-[#651a21]">
                {unidadSeleccionada?.codigo ?? 'M-19'}
              </strong>{' '}
              (también acepta <span className="font-mono">M-20</span>,{' '}
              <span className="font-mono">M-41</span>, etc.).
            </p>
          </div>
          <div className="rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3">
            <div className="font-bold text-[#20282f]">3. Parámetros recomendados</div>
            <ul className="mt-1 space-y-0.5 text-[#546470]">
              <li>• Frecuencia: <strong>10 segundos</strong></li>
              <li>• Distancia: <strong>10 metros</strong></li>
              <li>• Precisión de ubicación: <strong>Alta</strong></li>
            </ul>
          </div>
        </div>

        {/* URL del servidor (solo ADMIN ve el token secreto completo) */}
        {rol === 'ADMIN' ? (
          <div className="rounded-xl border border-[#c4daf8] bg-[#f5f9ff] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1d4ed8]">
                URL del servidor para pegar en Traccar Client (incluye token secreto)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void copiarUrlTraccar()}
                  disabled={!traccarCfg?.traccar_token}
                  className="bcbm-btn bcbm-btn-primary py-1.5 px-3 text-xs"
                >
                  {copiadoUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiadoUrl ? 'Copiada' : 'Copiar URL'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void probarPingTraccar()}
                  disabled={traccarBusy || !traccarCfg?.traccar_activo}
                  className="bcbm-btn bcbm-btn-secondary py-1.5 px-3 text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Probar con {unidadSeleccionada?.codigo ?? 'unidad'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void actualizarTraccar({ rotar_token: true })}
                  disabled={traccarBusy}
                  className="bcbm-btn bcbm-btn-danger py-1.5 px-3 text-xs"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Regenerar token</span>
                </button>
              </div>
            </div>
            <input
              type="text"
              readOnly
              aria-label="URL del servidor Traccar Client"
              className="bcbm-input font-mono text-xs bg-white"
              value={
                traccarCfg?.traccar_token
                  ? `${origin}/api/gps/traccar?token=${traccarCfg.traccar_token}`
                  : 'Cargando URL…'
              }
              onFocus={(e) => e.currentTarget.select()}
            />
            <p className="text-[11px] text-[#42505b]">
              Compatible tanto con el protocolo OsmAnd clásico (GET/POST) como con el formato JSON de
              Traccar Client v9+. Comparte esta URL únicamente con los teléfonos autorizados de la
              estación.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-[#e0e5e9] bg-[#f8f9fb] px-3.5 py-2.5 text-xs text-[#546470]">
            Por seguridad, la <strong>URL del servidor con token</strong> para configurar Traccar
            Client solo es visible para cuentas con rol <strong>Administrador</strong>. Solicítala a
            tu jefe de cabina o usa la <strong>Opción A</strong> arriba directamente desde este
            navegador.
          </div>
        )}
      </div>
    </div>
  );
}

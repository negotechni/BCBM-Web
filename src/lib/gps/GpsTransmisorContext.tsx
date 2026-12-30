'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from '@/lib/api-client';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface BatteryManagerLike {
  level: number;
}

export interface UnidadGpsActiva {
  id: number;
  codigo: string;
  tipo: string;
}

export interface LecturaGpsLive {
  lat: number;
  lon: number;
  velocidadKmh: number | null;
  precisionM: number | null;
  rumbo: number | null;
  bateriaPct: number | null;
  enviadoEn: string;
}

interface GpsTransmisorContextValue {
  transmitiendo: boolean;
  iniciando: boolean;
  unidadActiva: UnidadGpsActiva | null;
  wakeLockActivo: boolean;
  ultimaLectura: LecturaGpsLive | null;
  pingsEnviados: number;
  gpsError: string | null;
  gpsOkMsg: string | null;
  iniciarTransmision: (unidad: UnidadGpsActiva) => void;
  detenerTransmision: (silencioso?: boolean) => Promise<void>;
  limpiarMensajesGps: () => void;
}

const GpsTransmisorContext = createContext<GpsTransmisorContextValue | null>(null);

const MIN_PING_MS = 5000;
const HEARTBEAT_MS = 25000;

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

export function GpsTransmisorProvider({ children }: { children: ReactNode }) {
  const [transmitiendo, setTransmitiendo] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [unidadActiva, setUnidadActiva] = useState<UnidadGpsActiva | null>(null);
  const [wakeLockActivo, setWakeLockActivo] = useState(false);
  const [ultimaLectura, setUltimaLectura] = useState<LecturaGpsLive | null>(null);
  const [pingsEnviados, setPingsEnviados] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsOkMsg, setGpsOkMsg] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const ultimoEnvioMsRef = useRef<number>(0);
  const ultimaCoordRef = useRef<{ lat: number; lon: number } | null>(null);
  const unidadActivaRef = useRef<UnidadGpsActiva | null>(null);
  const enviandoPingRef = useRef(false);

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
      const u = unidadActivaRef.current;
      if (!u || enviandoPingRef.current) return;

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
            unidad_id: u.id,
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
        setGpsError(null);
      } catch (err) {
        setGpsError(err instanceof Error ? err.message : 'Error al enviar coordenadas GPS.');
      } finally {
        enviandoPingRef.current = false;
      }
    },
    [leerBateria],
  );

  const limpiarRecursosLocales = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (heartbeatRef.current !== null) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  const detenerTransmision = useCallback(
    async (silencioso = false) => {
      limpiarRecursosLocales();
      await liberarWakeLock();

      const u = unidadActivaRef.current;
      unidadActivaRef.current = null;
      setUnidadActiva(null);
      setTransmitiendo(false);
      setIniciando(false);

      if (u) {
        try {
          await apiFetch(`/api/gps?unidadId=${u.id}`, { method: 'DELETE' });
          if (!silencioso) {
            setGpsOkMsg(`Transmisión GPS de ${u.codigo} detenida correctamente.`);
          }
        } catch {
          // noop
        }
      }
    },
    [liberarWakeLock, limpiarRecursosLocales],
  );

  const iniciarTransmision = useCallback(
    (unidad: UnidadGpsActiva) => {
      setGpsError(null);
      setGpsOkMsg(null);

      if (!Number.isInteger(unidad.id) || unidad.id <= 0) {
        setGpsError('Selecciona primero la unidad que vas a rastrear.');
        return;
      }
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setGpsError('Este navegador o dispositivo no soporta geolocalización GPS.');
        return;
      }

      // Si ya había otro watch activo, limpiarlo antes de iniciar el nuevo
      limpiarRecursosLocales();

      setIniciando(true);
      setTransmitiendo(false);
      setPingsEnviados(0);
      setUltimaLectura(null);
      setUnidadActiva(unidad);
      ultimoEnvioMsRef.current = 0;
      ultimaCoordRef.current = null;
      unidadActivaRef.current = unidad;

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
            setGpsError(
              'Permiso de ubicación denegado. Activa el permiso de Ubicación para este sitio en los ajustes de tu navegador.',
            );
            void detenerTransmision(true);
          } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
            setGpsError('No se pudo obtener señal GPS. Verifica que el GPS del teléfono esté encendido.');
          } else if (geoErr.code === geoErr.TIMEOUT) {
            setGpsError('Esperando señal satelital GPS… sal a cielo abierto o verifica la ubicación.');
          } else {
            setGpsError('Error al leer la ubicación GPS del dispositivo.');
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 15000,
        },
      );
      watchIdRef.current = wid;

      // Heartbeat cada 25 s para mantener la señal fresca incluso si la unidad está detenida en escena
      heartbeatRef.current = setInterval(() => {
        if (!unidadActivaRef.current) return;
        const transcurrido = Date.now() - ultimoEnvioMsRef.current;
        if (transcurrido < HEARTBEAT_MS - 3000) return;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void enviarPosicion(pos, true);
          },
          () => undefined,
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 },
        );
      }, HEARTBEAT_MS);
    },
    [activarWakeLock, detenerTransmision, enviarPosicion, limpiarRecursosLocales],
  );

  const limpiarMensajesGps = useCallback(() => {
    setGpsError(null);
    setGpsOkMsg(null);
  }, []);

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

  // Al cerrar la pestaña o salir completamente de la app, liberar watch y notificar fin con keepalive
  useEffect(() => {
    const onPageHide = () => {
      const u = unidadActivaRef.current;
      if (u) {
        try {
          void fetch(`/api/gps?unidadId=${u.id}`, {
            method: 'DELETE',
            keepalive: true,
          });
        } catch {
          // noop
        }
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      limpiarRecursosLocales();
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        void wakeLockRef.current.release().catch(() => undefined);
      }
    };
  }, [limpiarRecursosLocales]);

  return (
    <GpsTransmisorContext.Provider
      value={{
        transmitiendo,
        iniciando,
        unidadActiva,
        wakeLockActivo,
        ultimaLectura,
        pingsEnviados,
        gpsError,
        gpsOkMsg,
        iniciarTransmision,
        detenerTransmision,
        limpiarMensajesGps,
      }}
    >
      {children}
    </GpsTransmisorContext.Provider>
  );
}

export function useGpsTransmisor() {
  const ctx = useContext(GpsTransmisorContext);
  if (!ctx) {
    throw new Error('useGpsTransmisor debe usarse dentro de GpsTransmisorProvider.');
  }
  return ctx;
}

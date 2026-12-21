'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Compass,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  Eye,
  Flame,
  Globe,
  History,
  Layers,
  Loader2,
  MapPin,
  Mountain,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Route,
  Search,
  Trash2,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  construirReferenciaNicaragua,
  textoFichaWhatsapp,
  urlGoogleMaps,
  urlMapillary,
  urlStreetView,
  urlWaze,
  urlWhatsappCompartir,
} from '@/lib/domain/cabina-helpers';
import {
  BCBM_ESTACION_CENTRAL,
  ESTADO_EMERGENCIA_LABELS,
  ESTADO_HIDRANTE_LABELS,
  normalizarBusqueda,
  PRIORIDAD_LABELS,
} from '@/lib/domain/constants';
import { formatearFechaHora, hoyManagua } from '@/lib/domain/datetime';
import { formatearDuracionRuta, generarCsvRuta } from '@/lib/domain/gps-ruta';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import managuaDistritosRaw from '@/lib/domain/managua-distritos.json';
import type {
  EstadoHidrante,
  HidranteRow,
  ResumenRutaGps,
  UnidadRow,
  UnidadUbicacionLive,
  UnidadUbicacionPunto,
} from '@/lib/domain/types';
import { useCabinaRealtime } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';
import type {
  DistritoProps,
  EstiloMapa,
  MapaEmergenciaItem,
} from './MapaLeafletCanvas';

const DISTRITOS_LISTA = (
  managuaDistritosRaw as unknown as { features: { properties: DistritoProps }[] }
).features.map((f) => f.properties);

const MapaLeafletCanvas = dynamic(() => import('./MapaLeafletCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] sm:h-[460px] lg:h-[540px] items-center justify-center rounded-xl border border-[#d8dfe5] bg-[#f5f7f9] text-sm text-[#697580]">
      <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#b8242c]" />
      Cargando mapa de Managua por distritos…
    </div>
  ),
});

export function MapaOperativoView() {
  const [emergencias, setEmergencias] = useState<MapaEmergenciaItem[]>([]);
  const [hidrantes, setHidrantes] = useState<HidranteRow[]>([]);
  const [ubicacionesUnidades, setUbicacionesUnidades] = useState<UnidadUbicacionLive[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [incluirCerradas, setIncluirCerradas] = useState(false);
  const [mostrarDistritos, setMostrarDistritos] = useState(true);
  const [mostrarHospitales, setMostrarHospitales] = useState(true);
  const [mostrarHidrantes, setMostrarHidrantes] = useState(true);
  const [mostrarEstacion, setMostrarEstacion] = useState(true);
  const [mostrarUnidadesGps, setMostrarUnidadesGps] = useState(true);
  const [estiloMapa, setEstiloMapa] = useState<EstiloMapa>('calles');
  const [modoMarcarHidrante, setModoMarcarHidrante] = useState(false);
  const [modoStreetView, setModoStreetView] = useState(false);
  const [streetViewCoord, setStreetViewCoord] = useState<{ lat: number; lon: number } | null>(null);
  const [focusCoord, setFocusCoord] = useState<{
    lat: number;
    lon: number;
    zoom?: number;
    key: number;
  } | null>(null);
  const [copiadoId, setCopiadoId] = useState<number | null>(null);
  const [buscarHospital, setBuscarHospital] = useState('');

  // Historial de recorrido / ruta por unidad
  const [flotaLista, setFlotaLista] = useState<UnidadRow[]>([]);
  const [unidadesConRutaIds, setUnidadesConRutaIds] = useState<number[]>([]);
  const [histUnidadId, setHistUnidadId] = useState('');
  const [histFecha, setHistFecha] = useState(() => hoyManagua());
  const [histRango, setHistRango] = useState<'dia' | '1h' | '4h' | '12h'>('dia');
  const [histLoading, setHistLoading] = useState(false);
  const [rutaActiva, setRutaActiva] = useState<{
    routeKey: number;
    codigoUnidad: string;
    puntos: UnidadUbicacionPunto[];
    resumen: ResumenRutaGps;
  } | null>(null);
  const [playbackIdx, setPlaybackIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const rutaHistorialMemo = useMemo(
    () =>
      rutaActiva
        ? {
            routeKey: rutaActiva.routeKey,
            codigoUnidad: rutaActiva.codigoUnidad,
            puntos: rutaActiva.puntos,
          }
        : null,
    [rutaActiva],
  );

  // Modal hidrante
  const [modalHidrante, setModalHidrante] = useState(false);
  const [editHidrante, setEditHidrante] = useState<HidranteRow | null>(null);
  const [hCodigo, setHCodigo] = useState('');
  const [hUbicacion, setHUbicacion] = useState('');
  const [hReferencia, setHReferencia] = useState('');
  const [hEstado, setHEstado] = useState<EstadoHidrante>('OPERATIVO');
  const [hLat, setHLat] = useState(String(BCBM_ESTACION_CENTRAL.latitud));
  const [hLon, setHLon] = useState(String(BCBM_ESTACION_CENTRAL.longitud));
  const [hObs, setHObs] = useState('');
  const [hSaving, setHSaving] = useState(false);
  const [hError, setHError] = useState<string | null>(null);

  const [nicPunto, setNicPunto] = useState('');
  const [nicCuadras, setNicCuadras] = useState('1 cuadra');
  const [nicRumbo, setNicRumbo] = useState('al lago');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        emergencias: MapaEmergenciaItem[];
        hidrantes: HidranteRow[];
        ubicacionesUnidades?: UnidadUbicacionLive[];
      }>(`/api/mapa?incluirCerradas=${incluirCerradas}`);
      setEmergencias(res.emergencias);
      setHidrantes(res.hidrantes);
      setUbicacionesUnidades(res.ubicacionesUnidades ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el mapa operativo.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, [incluirCerradas]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Cargar catálogo de unidades y cuáles tienen historial en la fecha/rango seleccionado
  const cargarUnidadesHistorial = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ fecha: histFecha, rango: histRango });
      const res = await apiFetch<{
        unidades: UnidadRow[];
        unidadesConPuntosIds: number[];
      }>(`/api/gps/historial?${qs.toString()}`);
      setFlotaLista(res.unidades);
      setUnidadesConRutaIds(res.unidadesConPuntosIds);
      setHistUnidadId((prev) => {
        if (prev) return prev;
        if (res.unidadesConPuntosIds[0]) return String(res.unidadesConPuntosIds[0]);
        if (res.unidades[0]) return String(res.unidades[0].id);
        return '';
      });
    } catch {
      // noop
    }
  }, [histFecha, histRango]);

  useEffect(() => {
    void cargarUnidadesHistorial();
  }, [cargarUnidadesHistorial]);

  // Reproducción paso a paso de la ruta histórica
  useEffect(() => {
    if (!playing || !rutaActiva || rutaActiva.puntos.length < 2) return;
    const id = window.setInterval(() => {
      setPlaybackIdx((prev) => {
        const next = prev === null ? 0 : prev + 1;
        if (next >= rutaActiva.puntos.length) {
          setPlaying(false);
          return rutaActiva.puntos.length - 1;
        }
        return next;
      });
    }, 650);
    return () => window.clearInterval(id);
  }, [playing, rutaActiva]);

  async function consultarRecorrido(unidadIdOverride?: number) {
    const uid = unidadIdOverride ?? Number(histUnidadId);
    if (!Number.isInteger(uid) || uid <= 0) {
      setError('Selecciona una unidad para consultar su recorrido.');
      return;
    }
    if (unidadIdOverride) setHistUnidadId(String(unidadIdOverride));
    setHistLoading(true);
    setPlaying(false);
    setError(null);
    try {
      const qs = new URLSearchParams({
        unidadId: String(uid),
        fecha: histFecha,
        rango: histRango,
      });
      const res = await apiFetch<{
        unidades: UnidadRow[];
        unidadesConPuntosIds: number[];
        puntos: UnidadUbicacionPunto[];
        resumen: ResumenRutaGps;
      }>(`/api/gps/historial?${qs.toString()}`);
      setFlotaLista(res.unidades);
      setUnidadesConRutaIds(res.unidadesConPuntosIds);
      const u = res.unidades.find((item) => item.id === uid);
      const codigo = u?.codigo ?? `#${uid}`;
      if (res.puntos.length === 0) {
        setRutaActiva(null);
        setPlaybackIdx(null);
        setOkMsg(`La unidad ${codigo} no tiene puntos GPS registrados en el período seleccionado.`);
      } else {
        setRutaActiva({
          routeKey: Date.now(),
          codigoUnidad: codigo,
          puntos: res.puntos,
          resumen: res.resumen,
        });
        setPlaybackIdx(res.puntos.length - 1);
        setOkMsg(
          `Recorrido de ${codigo} cargado: ${res.resumen.totalPuntos} puntos · ${res.resumen.distanciaKm} km.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el historial de recorrido.');
    } finally {
      setHistLoading(false);
    }
  }

  function descargarCsvRecorrido() {
    if (!rutaActiva || rutaActiva.puntos.length === 0) return;
    const csv = generarCsvRuta(rutaActiva.codigoUnidad, rutaActiva.puntos);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BCBM-Recorrido-${rutaActiva.codigoUnidad}-${histFecha}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useCabinaRealtime({
    tablas: ['emergencia', 'salida_unidad', 'hidrante', 'unidad_ubicacion'],
    onChange: () => {
      void cargar(true);
    },
  });

  function abrirModalHidrante(h: HidranteRow | null, coords?: { lat: number; lon: number }) {
    setEditHidrante(h);
    setHError(null);
    setHCodigo(h?.codigo ?? '');
    setHUbicacion(h?.ubicacion ?? '');
    setHReferencia(h?.referencia ?? '');
    setHEstado(h?.estado ?? 'OPERATIVO');
    setHLat(String(coords?.lat ?? h?.latitud ?? BCBM_ESTACION_CENTRAL.latitud));
    setHLon(String(coords?.lon ?? h?.longitud ?? BCBM_ESTACION_CENTRAL.longitud));
    setHObs(h?.observacion ?? '');
    setNicPunto('');
    setModoMarcarHidrante(false);
    setModalHidrante(true);
  }

  async function guardarHidrante(e: React.FormEvent) {
    e.preventDefault();
    if (hSaving) return;
    setHSaving(true);
    setHError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/hidrantes', {
        method: 'POST',
        body: JSON.stringify({
          id: editHidrante?.id ?? null,
          codigo: hCodigo,
          ubicacion: hUbicacion,
          referencia: hReferencia || null,
          estado: hEstado,
          latitud: Number(hLat),
          longitud: Number(hLon),
          observacion: hObs || null,
        }),
      });
      setModalHidrante(false);
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setHError(err instanceof Error ? err.message : 'No se pudo guardar el hidrante.');
    } finally {
      setHSaving(false);
    }
  }

  async function eliminarHidrante() {
    if (!editHidrante || hSaving) return;
    if (!window.confirm(`¿Eliminar el hidrante ${editHidrante.codigo} del mapa?`)) return;
    setHSaving(true);
    setHError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(`/api/hidrantes/${editHidrante.id}`, {
        method: 'DELETE',
      });
      setModalHidrante(false);
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setHError(err instanceof Error ? err.message : 'No se pudo eliminar el hidrante.');
    } finally {
      setHSaving(false);
    }
  }

  async function copiarFicha(em: MapaEmergenciaItem) {
    const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`;
    const texto = textoFichaWhatsapp({
      acta: actaTxt,
      tipo: em.tipo_nombre,
      prioridad: em.prioridad,
      direccion: em.direccion,
      escuadra: em.escuadra,
      unidades: em.salidas.map((s) => s.unidad_codigo),
      latitud: em.latitud,
      longitud: em.longitud,
    });
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(em.id);
      setOkMsg(`Ficha de ${actaTxt} copiada lista para WhatsApp.`);
      window.setTimeout(() => setCopiadoId((prev) => (prev === em.id ? null : prev)), 2500);
    } catch {
      setError('No se pudo copiar al portapapeles.');
    }
  }

  const conCoord = useMemo(
    () => emergencias.filter((e) => e.latitud !== null && e.longitud !== null),
    [emergencias],
  );
  const hidrantesOperativos = useMemo(
    () => hidrantes.filter((h) => h.estado === 'OPERATIVO').length,
    [hidrantes],
  );
  const hospitalesConGps = useMemo(
    () => HOSPITALES_MANAGUA.filter((h) => h.latitud !== null && h.longitud !== null).length,
    [],
  );
  const hospitalesFiltrados = useMemo(() => {
    const q = normalizarBusqueda(buscarHospital);
    if (!q) return HOSPITALES_MANAGUA;
    return HOSPITALES_MANAGUA.filter((h) =>
      normalizarBusqueda(`${h.codigo} ${h.nombre} ${h.distrito ?? ''} ${h.nota ?? ''}`).includes(q),
    );
  }, [buscarHospital]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">GEOLOCALIZACIÓN DE CABINA</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Mapa operativo de Managua
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            División oficial por Distritos I–VII, Estación Central BCBM (contiguo al MTI), hospitales con
            código radial (H-1 a H-20), hidrantes y emergencias en tiempo real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/rastreo"
            className="bcbm-btn bcbm-btn-secondary border-[#bde0cb] bg-[#f4fbf7] text-[#1c6b42] hover:bg-[#e5f6ec]"
            title="Transmitir GPS en vivo desde este teléfono o dispositivo"
          >
            <Radio className="h-4 w-4 text-[#1f8a52]" />
            <span>Transmitir GPS</span>
          </Link>
          <button
            type="button"
            onClick={() =>
              setFocusCoord({
                lat: BCBM_ESTACION_CENTRAL.latitud,
                lon: BCBM_ESTACION_CENTRAL.longitud,
                zoom: 16,
                key: Date.now(),
              })
            }
            className="bcbm-btn bcbm-btn-secondary"
            title="Centrar en Estación Central BCBM contiguo al MTI"
          >
            <MapPin className="h-4 w-4 text-[#651a21]" />
            <span>Estación BCBM (MTI)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModoStreetView(false);
              setModoMarcarHidrante((v) => !v);
            }}
            className={`bcbm-btn ${modoMarcarHidrante ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'}`}
          >
            <Droplets className="h-4 w-4" />
            <span>{modoMarcarHidrante ? 'Haz clic en el mapa…' : 'Marcar hidrante'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModoMarcarHidrante(false);
              setModoStreetView((v) => {
                if (v) setStreetViewCoord(null);
                return !v;
              });
            }}
            className={`bcbm-btn ${
              modoStreetView
                ? 'border-[#d99b00] bg-[#f5b700] text-[#20282f] hover:bg-[#e5aa00]'
                : 'bcbm-btn-secondary border-[#efd38a] bg-[#fffaf0] text-[#8a5d16] hover:bg-[#fef2d2]'
            }`}
            title="Arrastra la personita amarilla o haz clic en cualquier calle para abrir Google Street View 360°"
          >
            <UserRound className="h-4 w-4" />
            <span>{modoStreetView ? 'Salir Vista de calle' : 'Vista de calle (360°)'}</span>
          </button>
          <button
            type="button"
            onClick={() => abrirModalHidrante(null)}
            className="bcbm-btn bcbm-btn-primary"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo hidrante</span>
          </button>
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={loading}
            className="bcbm-btn bcbm-btn-secondary"
            aria-label="Actualizar mapa"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {modoMarcarHidrante && (
        <div className="rounded-lg border border-[#e9c878] bg-[#fff9e8] px-4 py-2.5 text-xs font-semibold text-[#7a5410]">
          Modo selección activo: haz clic sobre cualquier punto del mapa para registrar un hidrante en esas
          coordenadas exactas.
        </div>
      )}

      {modoStreetView && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#efd38a] bg-[#fff9e6] px-4 py-2.5 text-xs text-[#6e4a0c]">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f5b700] text-[#20282f] font-bold">
              <UserRound className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong>Vista de calle (Pegman) activa:</strong> arrastra la personita amarilla a
              cualquier calle o haz clic sobre una esquina para ver la calle en 360°.
            </span>
          </div>
          {streetViewCoord && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={urlStreetView(streetViewCoord.lat, streetViewCoord.lon)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#f5b700] px-3 py-1.5 text-xs font-bold text-[#20282f] shadow-xs hover:bg-[#e3a800]"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Abrir Google Street View 360°</span>
              </a>
              <a
                href={urlMapillary(streetViewCoord.lat, streetViewCoord.lon)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f4d7a] hover:bg-[#edf4fc]"
              >
                <span>Mapillary 360°</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Barra de capas + enfoque rápido por Distrito I-VII */}
      <div className="bcbm-card space-y-2.5 p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={mostrarUnidadesGps}
                onChange={(e) => setMostrarUnidadesGps(e.target.checked)}
                className="h-4 w-4 accent-[#15803d]"
              />
              <span>Unidades GPS en vivo ({ubicacionesUnidades.length})</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={mostrarDistritos}
                onChange={(e) => setMostrarDistritos(e.target.checked)}
                className="h-4 w-4 accent-[#2563eb]"
              />
              <span>Distritos I–VII</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={mostrarHospitales}
                onChange={(e) => setMostrarHospitales(e.target.checked)}
                className="h-4 w-4 accent-[#0f4c81]"
              />
              <span>Hospitales ({hospitalesConGps} en mapa)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={mostrarHidrantes}
                onChange={(e) => setMostrarHidrantes(e.target.checked)}
                className="h-4 w-4 accent-[#15803d]"
              />
              <span>
                Hidrantes ({hidrantesOperativos}/{hidrantes.length} operativos)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={mostrarEstacion}
                onChange={(e) => setMostrarEstacion(e.target.checked)}
                className="h-4 w-4 accent-[#651a21]"
              />
              <span>Estación BCBM (MTI)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={incluirCerradas}
                onChange={(e) => setIncluirCerradas(e.target.checked)}
                className="h-4 w-4 accent-[#b8242c]"
              />
              <span>Cerradas recientes</span>
            </label>
          </div>
          <div className="text-[#697580]">
            <strong>{conCoord.length}</strong> de {emergencias.length} emergencias con GPS
          </div>
        </div>

        {/* Botones rápidos de unidades transmitiendo GPS ahora mismo */}
        {ubicacionesUnidades.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#edf0f3] pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#15803d] mr-1">
              <Truck className="h-3.5 w-3.5" />
              Unidades en vivo:
            </span>
            {ubicacionesUnidades.map((u) => (
              <div key={u.unidad_id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMostrarUnidadesGps(true);
                    setFocusCoord({ lat: u.latitud, lon: u.longitud, zoom: 16, key: Date.now() });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-l-full border border-[#bde0cb] bg-[#eaf7ef] px-2.5 py-0.5 text-[11px] font-bold text-[#1c6b42] hover:bg-[#d7f0e0]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#1f8a52] animate-pulse" />
                  <span>{u.unidad_codigo}</span>
                  {u.velocidad_kmh !== null && (
                    <span className="font-mono text-[10px] opacity-80">{u.velocidad_kmh} km/h</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void consultarRecorrido(u.unidad_id)}
                  title={`Ver historial de recorrido de ${u.unidad_codigo}`}
                  className="inline-flex items-center gap-1 rounded-r-full border border-l-0 border-[#c4daf8] bg-[#edf4fc] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8] hover:bg-[#dbeafe]"
                >
                  <Route className="h-3 w-3" />
                  <span>Ruta</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Selector de estilo de mapa (Calles / Satélite / Híbrido / Relieve / Nocturno) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#edf0f3] pt-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
            <Globe className="h-3.5 w-3.5" />
            Vista del mapa:
          </span>
          {(
            [
              { id: 'calles', label: 'Calles', icon: MapPin },
              { id: 'satelite', label: 'Satélite', icon: Globe },
              { id: 'hibrido', label: 'Híbrido (Satélite + Calles)', icon: Layers },
              { id: 'relieve', label: 'Relieve', icon: Mountain },
              { id: 'oscuro', label: 'Nocturno', icon: Moon },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = estiloMapa === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setEstiloMapa(id)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                  active
                    ? 'border-[#651a21] bg-[#651a21] text-white'
                    : 'border-[#d8dfe5] bg-white text-[#34414c] hover:bg-[#edf1f4]'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Botones rápidos de enfoque por Distrito */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#edf0f3] pt-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
            <Layers className="h-3.5 w-3.5" />
            Distritos:
          </span>
          <button
            type="button"
            onClick={() => setFocusCoord({ lat: 12.134, lon: -86.268, zoom: 12, key: Date.now() })}
            className="rounded-full border border-[#d8dfe5] bg-[#f8f9fb] px-2.5 py-0.5 text-[11px] font-bold text-[#34414c] hover:bg-[#edf1f4]"
          >
            Todo Managua
          </button>
          {DISTRITOS_LISTA.map((d) => (
            <button
              key={d.numero}
              type="button"
              onClick={() =>
                setFocusCoord({ lat: d.labelLat, lon: d.labelLon, zoom: 13, key: Date.now() })
              }
              style={{ borderColor: d.color, color: d.color }}
              className="rounded-full border bg-white px-2.5 py-0.5 text-[11px] font-bold transition-opacity hover:opacity-80"
            >
              {d.nombre}
            </button>
          ))}
        </div>
      </div>

      {/* Historial de recorrido / ruta de unidades */}
      <div className="bcbm-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex items-center gap-1.5 pb-1.5 mr-1">
            <History className="h-4 w-4 text-[#1d4ed8]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#1d4ed8]">
              Historial de recorrido
            </span>
          </div>

          <div className="w-full sm:w-52">
            <label htmlFor="hist-unidad" className="bcbm-label">
              Unidad
            </label>
            <select
              id="hist-unidad"
              className="bcbm-input text-xs"
              value={histUnidadId}
              onChange={(e) => setHistUnidadId(e.target.value)}
            >
              <option value="">Selecciona unidad…</option>
              {flotaLista.map((u) => {
                const tiene = unidadesConRutaIds.includes(u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {tiene ? '● ' : ''}
                    {u.codigo} — {u.tipo}
                    {tiene ? ' (con ruta)' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="w-[calc(50%-6px)] sm:w-36">
            <label htmlFor="hist-rango" className="bcbm-label">
              Período
            </label>
            <select
              id="hist-rango"
              className="bcbm-input text-xs"
              value={histRango}
              onChange={(e) => setHistRango(e.target.value as 'dia' | '1h' | '4h' | '12h')}
            >
              <option value="dia">Día completo</option>
              <option value="1h">Última hora</option>
              <option value="4h">Últimas 4 horas</option>
              <option value="12h">Últimas 12 horas</option>
            </select>
          </div>

          {histRango === 'dia' && (
            <div className="w-[calc(50%-6px)] sm:w-40">
              <label htmlFor="hist-fecha" className="bcbm-label">
                Fecha
              </label>
              <input
                id="hist-fecha"
                type="date"
                className="bcbm-input text-xs"
                value={histFecha}
                onChange={(e) => setHistFecha(e.target.value)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => void consultarRecorrido()}
              disabled={histLoading || !histUnidadId}
              className="bcbm-btn bcbm-btn-primary text-xs"
            >
              {histLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Route className="h-3.5 w-3.5" />
              )}
              <span>Ver recorrido</span>
            </button>
            {rutaActiva && (
              <>
                <button
                  type="button"
                  onClick={descargarCsvRecorrido}
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setRutaActiva(null);
                    setPlaybackIdx(null);
                  }}
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Resumen + Reproductor interactivo cuando hay una ruta cargada */}
        {rutaActiva && (
          <div className="rounded-lg border border-[#c4daf8] bg-[#f5f9ff] p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#1d4ed8] px-2 py-0.5 font-display text-xs font-bold text-white">
                  {rutaActiva.codigoUnidad}
                </span>
                <span className="font-bold text-[#20282f]">
                  {rutaActiva.resumen.distanciaKm} km recorridos
                </span>
                <span className="text-[#546470]">
                  · Vel. máx: <strong>{rutaActiva.resumen.velocidadMaxKmh} km/h</strong>
                </span>
                <span className="text-[#546470]">
                  · Duración:{' '}
                  <strong>{formatearDuracionRuta(rutaActiva.resumen.duracionSegundos)}</strong>
                </span>
                <span className="text-[#697580]">({rutaActiva.resumen.totalPuntos} puntos)</span>
              </div>
              {rutaActiva.resumen.inicioEn && rutaActiva.resumen.finEn && (
                <span className="text-[11px] text-[#546470]">
                  {formatearFechaHora(rutaActiva.resumen.inicioEn, '—', false)} →{' '}
                  {formatearFechaHora(rutaActiva.resumen.finEn, '—', false)}
                </span>
              )}
            </div>

            {rutaActiva.puntos.length >= 2 && playbackIdx !== null && (
              <div className="flex flex-wrap items-center gap-3 border-t border-[#dce8fa] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!playing && playbackIdx >= rutaActiva.puntos.length - 1) {
                      setPlaybackIdx(0);
                    }
                    setPlaying((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1d4ed8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e40af]"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{playing ? 'Pausar' : 'Reproducir'}</span>
                </button>
                <input
                  type="range"
                  aria-label="Línea de tiempo del recorrido"
                  min={0}
                  max={rutaActiva.puntos.length - 1}
                  value={playbackIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setPlaybackIdx(Number(e.target.value));
                  }}
                  className="flex-1 min-w-[160px] accent-[#1d4ed8]"
                />
                {(() => {
                  const pt = rutaActiva.puntos[playbackIdx];
                  if (!pt) return null;
                  return (
                    <div className="font-mono text-[11px] font-semibold text-[#20282f] whitespace-nowrap">
                      {formatearFechaHora(pt.registrado_en, '—', false)} ·{' '}
                      {pt.velocidad_kmh !== null ? `${pt.velocidad_kmh} km/h` : '0 km/h'}
                      {pt.bateria_pct !== null ? ` · ${pt.bateria_pct}%` : ''}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mapa + panel lateral de emergencias */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <MapaLeafletCanvas
            emergencias={emergencias}
            hidrantes={hidrantes}
            ubicacionesUnidades={ubicacionesUnidades}
            rutaHistorial={rutaHistorialMemo}
            rutaPlaybackIdx={playbackIdx}
            estiloMapa={estiloMapa}
            mostrarDistritos={mostrarDistritos}
            mostrarHospitales={mostrarHospitales}
            mostrarHidrantes={mostrarHidrantes}
            mostrarEstacion={mostrarEstacion}
            mostrarUnidadesGps={mostrarUnidadesGps}
            modoMarcarHidrante={modoMarcarHidrante}
            modoStreetView={modoStreetView}
            focusCoord={focusCoord}
            onMapClick={(lat, lon) => abrirModalHidrante(null, { lat, lon })}
            onEditarHidrante={(h) => abrirModalHidrante(h)}
            onStreetViewSelect={(lat, lon) => setStreetViewCoord({ lat, lon })}
          />
        </div>

        <div className="flex flex-col gap-3 lg:col-span-4">
          <div className="bcbm-card flex max-h-[420px] lg:max-h-[540px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#e5eaee] bg-[#fafbfc] px-4 py-3">
              <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#20282f]">
                <Flame className="h-4 w-4 text-[#b8242c]" />
                <span>Emergencias ({emergencias.length})</span>
              </div>
              <span className="text-[11px] text-[#697580]">Clic para centrar</span>
            </div>
            <div className="flex-1 divide-y divide-[#edf0f3] overflow-y-auto">
              {emergencias.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#697580]">
                  No hay emergencias activas en este momento.
                </div>
              ) : (
                emergencias.map((em) => {
                  const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `#${em.id}`;
                  const tieneGps = em.latitud !== null && em.longitud !== null;
                  return (
                    <div key={em.id} className="space-y-2 p-3.5 hover:bg-[#f8fafc]">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          disabled={!tieneGps}
                          onClick={() =>
                            tieneGps &&
                            setFocusCoord({
                              lat: em.latitud!,
                              lon: em.longitud!,
                              zoom: 16,
                              key: Date.now(),
                            })
                          }
                          className="text-left disabled:cursor-default"
                        >
                          <div className="text-sm font-bold text-[#20282f] hover:text-[#b8242c]">
                            {actaTxt} · {em.tipo_nombre}
                          </div>
                          <div className="text-xs text-[#546470]">
                            {em.direccion || 'Sin dirección'}
                          </div>
                        </button>
                        <Badge
                          label={
                            em.prioridad
                              ? PRIORIDAD_LABELS[em.prioridad]
                              : ESTADO_EMERGENCIA_LABELS[em.estado]
                          }
                          tone={
                            em.estado === 'CERRADA'
                              ? 'neutral'
                              : em.prioridad === 'CRITICA'
                                ? 'danger'
                                : 'warning'
                          }
                        />
                      </div>

                      <div className="text-[11px] text-[#697580]">
                        {formatearFechaHora(em.fecha_hora, '—', false)}
                        {em.salidas.length > 0 && (
                          <> · Unidades: <strong>{em.salidas.map((s) => s.unidad_codigo).join(', ')}</strong></>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copiarFicha(em)}
                          className="inline-flex items-center gap-1 rounded border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                        >
                          {copiadoId === em.id ? (
                            <Check className="h-3 w-3 text-[#1f6b40]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiadoId === em.id ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        <a
                          href={urlWhatsappCompartir(
                            textoFichaWhatsapp({
                              acta: actaTxt,
                              tipo: em.tipo_nombre,
                              prioridad: em.prioridad,
                              direccion: em.direccion,
                              escuadra: em.escuadra,
                              unidades: em.salidas.map((s) => s.unidad_codigo),
                              latitud: em.latitud,
                              longitud: em.longitud,
                            }),
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-[#bde0cb] bg-[#eaf7ef] px-2 py-1 text-[11px] font-bold text-[#1f6b40] hover:bg-[#dbf1e3]"
                        >
                          <span>WhatsApp</span>
                        </a>
                        {tieneGps ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setFocusCoord({
                                  lat: em.latitud!,
                                  lon: em.longitud!,
                                  zoom: 16,
                                  key: Date.now(),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#651a21] hover:bg-[#fdf2f3]"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>Centrar</span>
                            </button>
                            <a
                              href={urlGoogleMaps(em.latitud!, em.longitud!)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Maps</span>
                            </a>
                            <a
                              href={urlWaze(em.latitud!, em.longitud!)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                            >
                              <Navigation className="h-3 w-3" />
                              <span>Waze</span>
                            </a>
                          </>
                        ) : (
                          <span className="text-[10px] italic text-[#89949e]">Sin GPS (solo dirección)</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Guía de códigos radiales de Hospitales (H-1 a H-20) */}
      <div className="bcbm-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#0f4c81]" />
            <h2 className="font-display text-base font-bold text-[#20282f]">
              Directorio de Hospitales y Códigos Radiales (H-1 a H-20)
            </h2>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
            <input
              type="search"
              className="bcbm-input pl-8 text-xs"
              placeholder="Buscar código (ej. H-8) o hospital…"
              value={buscarHospital}
              onChange={(e) => setBuscarHospital(e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {hospitalesFiltrados.map((h) => {
            const enMapa = h.latitud !== null && h.longitud !== null;
            return (
              <div
                key={h.codigo}
                className={`flex flex-col justify-between rounded-lg border p-2.5 text-xs ${
                  enMapa ? 'border-[#dce5ef] bg-[#fafcff]' : 'border-[#e5eaee] bg-[#f8f9fb]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                        enMapa ? 'bg-[#0f4c81] text-white' : 'bg-[#5a6a77] text-white'
                      }`}
                    >
                      {enMapa && <span className="text-[#fca5a5]">+</span>}
                      {h.codigo}
                    </span>
                    {h.distrito ? (
                      <span className="text-[10px] font-semibold text-[#697580]">{h.distrito}</span>
                    ) : (
                      <span className="text-[10px] italic text-[#89949e]">Código radial</span>
                    )}
                  </div>
                  <div className="mt-1.5 font-semibold text-[#20282f]">{h.nombre}</div>
                  {h.nota && <div className="mt-0.5 text-[11px] text-[#697580]">{h.nota}</div>}
                </div>
                {enMapa && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#e8eef5] pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarHospitales(true);
                        setFocusCoord({
                          lat: h.latitud!,
                          lon: h.longitud!,
                          zoom: 16,
                          key: Date.now(),
                        });
                      }}
                      className="text-[11px] font-bold text-[#0f4c81] hover:underline"
                    >
                      Ver en mapa
                    </button>
                    <a
                      href={urlGoogleMaps(h.latitud!, h.longitud!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#465560] hover:underline"
                    >
                      Maps
                    </a>
                    <a
                      href={urlWaze(h.latitud!, h.longitud!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#465560] hover:underline"
                    >
                      Waze
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabla de hidrantes registrados */}
      <div className="bcbm-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#15803d]" />
            <h2 className="font-display text-base font-bold text-[#20282f]">
              Hidrantes registrados ({hidrantes.length})
            </h2>
          </div>
          <span className="text-xs text-[#697580]">Haz clic en un hidrante para centrarlo o editarlo</span>
        </div>
        {hidrantes.length === 0 ? (
          <p className="text-xs text-[#697580]">
            Aún no hay hidrantes registrados. Usa <strong>Marcar hidrante</strong> o{' '}
            <strong>Nuevo hidrante</strong> para comenzar el inventario georreferenciado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Estado</th>
                  <th>Ubicación</th>
                  <th>Referencia nicaragüense</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {hidrantes.map((h) => (
                  <tr key={h.id}>
                    <td className="font-bold whitespace-nowrap">{h.codigo}</td>
                    <td>
                      <Badge
                        label={ESTADO_HIDRANTE_LABELS[h.estado]}
                        tone={
                          h.estado === 'OPERATIVO'
                            ? 'ok'
                            : h.estado === 'BAJA_PRESION'
                              ? 'warning'
                              : 'danger'
                        }
                      />
                    </td>
                    <td>{h.ubicacion}</td>
                    <td className="text-xs text-[#546470]">{h.referencia || '—'}</td>
                    <td className="whitespace-nowrap">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setFocusCoord({
                              lat: h.latitud,
                              lon: h.longitud,
                              zoom: 16,
                              key: Date.now(),
                            })
                          }
                          className="bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
                        >
                          Ver en mapa
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirModalHidrante(h)}
                          className="bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
                        >
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal registrar / editar hidrante */}
      <Modal
        open={modalHidrante}
        onClose={() => !hSaving && setModalHidrante(false)}
        title={editHidrante ? `Editar hidrante ${editHidrante.codigo}` : 'Registrar hidrante'}
        subtitle="Los hidrantes quedan visibles en tiempo real para toda la cabina."
        maxWidthClass="max-w-xl"
        footer={
          <>
            {editHidrante && (
              <button
                type="button"
                disabled={hSaving}
                onClick={() => void eliminarHidrante()}
                className="bcbm-btn bcbm-btn-danger mr-auto"
              >
                <Trash2 className="h-4 w-4" />
                <span>Eliminar</span>
              </button>
            )}
            <button
              type="button"
              disabled={hSaving}
              onClick={() => setModalHidrante(false)}
              className="bcbm-btn bcbm-btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-hidrante"
              disabled={hSaving}
              className="bcbm-btn bcbm-btn-primary"
            >
              {hSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Guardar hidrante</span>
            </button>
          </>
        }
      >
        <form id="form-hidrante" onSubmit={guardarHidrante} className="space-y-3.5">
          <FeedbackBanner tipo="error" mensaje={hError} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="h-cod" className="bcbm-label">
                Código *
              </label>
              <input
                id="h-cod"
                className="bcbm-input"
                placeholder="Ej. HID-001"
                value={hCodigo}
                onChange={(e) => setHCodigo(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="h-est" className="bcbm-label">
                Estado *
              </label>
              <select
                id="h-est"
                className="bcbm-input"
                value={hEstado}
                onChange={(e) => setHEstado(e.target.value as EstadoHidrante)}
              >
                <option value="OPERATIVO">Operativo</option>
                <option value="BAJA_PRESION">Baja presión</option>
                <option value="DANADO">Dañado</option>
                <option value="FUERA_DE_SERVICIO">Fuera de servicio</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="h-ub" className="bcbm-label">
              Ubicación / Barrio *
            </label>
            <input
              id="h-ub"
              className="bcbm-input"
              placeholder="Ej. Colonia Centroamérica, esquina sur"
              value={hUbicacion}
              onChange={(e) => setHUbicacion(e.target.value)}
              required
            />
          </div>

          <div className="rounded-md border border-[#e2e7eb] bg-[#fafbfc] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#651a21]">
              <Compass className="h-3.5 w-3.5" />
              <span>Referencia nicaragüense</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                className="bcbm-input text-xs"
                placeholder="De los semáforos X"
                value={nicPunto}
                onChange={(e) => setNicPunto(e.target.value)}
              />
              <input
                type="text"
                className="bcbm-input text-xs"
                placeholder="1 cuadra"
                value={nicCuadras}
                onChange={(e) => setNicCuadras(e.target.value)}
              />
              <select
                className="bcbm-input text-xs"
                value={nicRumbo}
                onChange={(e) => setNicRumbo(e.target.value)}
              >
                <option value="al lago">al lago</option>
                <option value="al sur">al sur</option>
                <option value="arriba">arriba</option>
                <option value="abajo">abajo</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="bcbm-input flex-1 text-xs"
                placeholder="Referencia exacta…"
                value={hReferencia}
                onChange={(e) => setHReferencia(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  const txt = construirReferenciaNicaragua({
                    puntoReferencia: nicPunto,
                    cuadras: nicCuadras,
                    rumbo: nicRumbo,
                  });
                  if (txt) setHReferencia(txt);
                }}
                className="bcbm-btn bcbm-btn-secondary text-xs"
              >
                Armar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-lat" className="bcbm-label">
                Latitud *
              </label>
              <input
                id="h-lat"
                type="number"
                step="any"
                className="bcbm-input font-mono text-xs"
                value={hLat}
                onChange={(e) => setHLat(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="h-lon" className="bcbm-label">
                Longitud *
              </label>
              <input
                id="h-lon"
                type="number"
                step="any"
                className="bcbm-input font-mono text-xs"
                value={hLon}
                onChange={(e) => setHLon(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="h-obs" className="bcbm-label">
              Observaciones (presión, tipo de rosca, llave)
            </label>
            <textarea
              id="h-obs"
              rows={2}
              className="bcbm-input"
              value={hObs}
              onChange={(e) => setHObs(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

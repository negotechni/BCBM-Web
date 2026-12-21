'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Compass,
  Copy,
  Crosshair,
  Download,
  Droplets,
  ExternalLink,
  Flame,
  Globe,
  History,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Mountain,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Route,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  construirReferenciaNicaragua,
  textoFichaWhatsapp,
  urlGoogleMaps,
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

type PanelTab = 'emergencias' | 'rutas' | 'hospitales' | 'hidrantes';

const DISTRITOS_LISTA = (
  managuaDistritosRaw as unknown as { features: { properties: DistritoProps }[] }
).features.map((f) => f.properties);

const ESTILOS_MAPA: {
  id: EstiloMapa;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'calles', label: 'Calles', shortLabel: 'Calles', icon: MapPin },
  { id: 'satelite', label: 'Satélite', shortLabel: 'Satélite', icon: Globe },
  { id: 'hibrido', label: 'Híbrido', shortLabel: 'Híbrido', icon: Layers },
  { id: 'relieve', label: 'Relieve', shortLabel: 'Relieve', icon: Mountain },
  { id: 'oscuro', label: 'Nocturno', shortLabel: 'Noche', icon: Moon },
];

const MapaLeafletCanvas = dynamic(() => import('./MapaLeafletCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#f1f4f7] text-sm text-[#697580]">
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

  // Estado visual e interactivo del mapa
  const [mapaExpandido, setMapaExpandido] = useState(false);
  const [panelDrawerAbierto, setPanelDrawerAbierto] = useState(false);
  const [capasAbiertas, setCapasAbiertas] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('emergencias');

  const [incluirCerradas, setIncluirCerradas] = useState(false);
  const [mostrarDistritos, setMostrarDistritos] = useState(true);
  const [mostrarHospitales, setMostrarHospitales] = useState(true);
  const [mostrarHidrantes, setMostrarHidrantes] = useState(true);
  const [mostrarEstacion, setMostrarEstacion] = useState(true);
  const [mostrarUnidadesGps, setMostrarUnidadesGps] = useState(true);
  const [estiloMapa, setEstiloMapa] = useState<EstiloMapa>('calles');
  const [modoMarcarHidrante, setModoMarcarHidrante] = useState(false);
  const [focusCoord, setFocusCoord] = useState<{
    lat: number;
    lon: number;
    zoom?: number;
    key: number;
  } | null>(null);

  const [copiadoId, setCopiadoId] = useState<number | null>(null);
  const [buscarHospital, setBuscarHospital] = useState('');
  const [buscarHidrante, setBuscarHidrante] = useState('');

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

  // Bloquear scroll del documento y permitir Escape para salir del modo pantalla completa
  useEffect(() => {
    if (!mapaExpandido) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalHidrante) {
        if (capasAbiertas) {
          setCapasAbiertas(false);
        } else if (modoMarcarHidrante) {
          setModoMarcarHidrante(false);
        } else {
          setMapaExpandido(false);
          setPanelDrawerAbierto(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mapaExpandido, modalHidrante, capasAbiertas, modoMarcarHidrante]);

  const cargar = useCallback(
    async (silencioso = false) => {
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
    },
    [incluirCerradas],
  );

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
        if (mapaExpandido && window.innerWidth < 768) {
          setPanelDrawerAbierto(false);
        }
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

  function centrarEn(lat: number, lon: number, zoom = 16) {
    setFocusCoord({ lat, lon, zoom, key: Date.now() });
    if (mapaExpandido && window.innerWidth < 768) {
      setPanelDrawerAbierto(false);
    }
  }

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

  const hidrantesFiltrados = useMemo(() => {
    const q = normalizarBusqueda(buscarHidrante);
    if (!q) return hidrantes;
    return hidrantes.filter((h) =>
      normalizarBusqueda(`${h.codigo} ${h.ubicacion} ${h.referencia ?? ''} ${h.estado}`).includes(q),
    );
  }, [hidrantes, buscarHidrante]);

  const renderPanelLateral = (esDrawer = false) => (
    <div
      className={`flex flex-col overflow-hidden bg-white ${
        esDrawer
          ? 'h-full w-full shadow-2xl border-l border-[#d8dfe5]'
          : 'bcbm-card h-[480px] sm:h-[560px] lg:h-[680px]'
      }`}
    >
      {/* Encabezado cuando se abre como drawer dentro de pantalla completa */}
      {esDrawer && (
        <div className="flex items-center justify-between border-b border-[#e5eaee] bg-[#651a21] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#e3b447]" />
            <span className="font-display text-sm font-bold">Panel Operativo</span>
          </div>
          <button
            type="button"
            onClick={() => setPanelDrawerAbierto(false)}
            aria-label="Cerrar panel operativo"
            className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pestañas unificadas del panel */}
      <div className="grid grid-cols-4 border-b border-[#e5eaee] bg-[#f8fafc] p-1.5 gap-1">
        {(
          [
            {
              id: 'emergencias',
              label: 'Actas',
              count: emergencias.length,
              icon: Flame,
              activeColor: 'bg-[#b8242c] text-white',
            },
            {
              id: 'rutas',
              label: 'GPS / Rutas',
              count: ubicacionesUnidades.length,
              icon: Route,
              activeColor: 'bg-[#1d4ed8] text-white',
            },
            {
              id: 'hospitales',
              label: 'Hosp.',
              count: HOSPITALES_MANAGUA.length,
              icon: Building2,
              activeColor: 'bg-[#0f4c81] text-white',
            },
            {
              id: 'hidrantes',
              label: 'Hidr.',
              count: hidrantes.length,
              icon: Droplets,
              activeColor: 'bg-[#15803d] text-white',
            },
          ] as const
        ).map(({ id, label, count, icon: Icon, activeColor }) => {
          const active = panelTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPanelTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-2 text-[11px] font-bold transition-all ${
                active
                  ? `${activeColor} shadow-xs`
                  : 'text-[#4f5f6d] hover:bg-[#edf1f5] hover:text-[#20282f]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Icon className="h-3.5 w-3.5" />
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-[#e3e9ef] text-[#34414c]'
                  }`}
                >
                  {count}
                </span>
              </div>
              <span className="truncate leading-tight">{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EMERGENCIAS */}
      {panelTab === 'emergencias' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#edf0f3] bg-[#fafbfc] px-3.5 py-2 text-[11px]">
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#42505b]">
              <input
                type="checkbox"
                checked={incluirCerradas}
                onChange={(e) => setIncluirCerradas(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#b8242c]"
              />
              <span>Incluir cerradas recientes</span>
            </label>
            <span className="text-[#697580] font-medium">
              {conCoord.length} con GPS
            </span>
          </div>
          <div className="flex-1 divide-y divide-[#edf0f3] overflow-y-auto overscroll-contain">
            {emergencias.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f5f9] text-[#89949e]">
                  <Flame className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-xs font-semibold text-[#42505b]">
                  Sin emergencias activas
                </p>
                <p className="mt-1 text-[11px] text-[#697580]">
                  Cuando se registre una emergencia aparecerá aquí en tiempo real.
                </p>
              </div>
            ) : (
              emergencias.map((em) => {
                const actaTxt = em.numero_acta ? `Acta ${em.numero_acta}` : `#${em.id}`;
                const tieneGps = em.latitud !== null && em.longitud !== null;
                return (
                  <div key={em.id} className="space-y-2 p-3.5 transition-colors hover:bg-[#f8fafc]">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        disabled={!tieneGps}
                        onClick={() => tieneGps && centrarEn(em.latitud!, em.longitud!, 16)}
                        className="text-left disabled:cursor-default"
                      >
                        <div className="text-xs font-bold text-[#20282f] hover:text-[#b8242c]">
                          {actaTxt} · {em.tipo_nombre}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#546470]">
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
                        <>
                          {' '}
                          · Unidades:{' '}
                          <strong className="text-[#20282f]">
                            {em.salidas.map((s) => s.unidad_codigo).join(', ')}
                          </strong>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copiarFicha(em)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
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
                        className="inline-flex items-center gap-1 rounded-md border border-[#bde0cb] bg-[#eaf7ef] px-2 py-1 text-[11px] font-bold text-[#1f6b40] hover:bg-[#dbf1e3]"
                      >
                        <span>WhatsApp</span>
                      </a>
                      {tieneGps ? (
                        <>
                          <button
                            type="button"
                            onClick={() => centrarEn(em.latitud!, em.longitud!, 16)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#f2c6c9] bg-[#fdf2f3] px-2 py-1 text-[11px] font-bold text-[#9b1c24] hover:bg-[#fbe3e5]"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>Centrar</span>
                          </button>
                          <a
                            href={urlGoogleMaps(em.latitud!, em.longitud!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Maps</span>
                          </a>
                          <a
                            href={urlWaze(em.latitud!, em.longitud!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#1f4d7a] hover:bg-[#ebf3fb]"
                          >
                            <Navigation className="h-3 w-3" />
                            <span>Waze</span>
                          </a>
                        </>
                      ) : (
                        <span className="text-[10px] italic text-[#89949e]">Sin GPS</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GPS EN VIVO + HISTORIAL DE RECORRIDO */}
      {panelTab === 'rutas' && (
        <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain divide-y divide-[#edf0f3]">
          {/* Unidades transmitiendo en vivo */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#15803d]">
                <Truck className="h-3.5 w-3.5" />
                <span>Unidades en vivo ({ubicacionesUnidades.length})</span>
              </div>
              <Link
                href="/rastreo"
                className="text-[11px] font-bold text-[#1c6b42] hover:underline"
              >
                Abrir GPS ↗
              </Link>
            </div>
            {ubicacionesUnidades.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#d8dfe5] bg-[#f8fafc] p-3 text-center text-[11px] text-[#697580]">
                Ninguna unidad transmitiendo señal GPS ahora mismo.
              </div>
            ) : (
              <div className="space-y-2">
                {ubicacionesUnidades.map((u) => (
                  <div
                    key={u.unidad_id}
                    className="rounded-lg border border-[#d7ebe0] bg-[#f5fbf7] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#1a3a2a]">
                        <span className="h-2 w-2 rounded-full bg-[#1f8a52] animate-pulse" />
                        <span>{u.unidad_codigo}</span>
                        <span className="text-[11px] font-normal text-[#546470]">
                          · {u.unidad_tipo}
                        </span>
                      </div>
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1c6b42] border border-[#cde6d7]">
                        {u.velocidad_kmh !== null ? `${u.velocidad_kmh} km/h` : '0 km/h'}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] text-[#546470]">
                      <span>{u.fuente === 'TRACCAR' ? 'Traccar 24/7' : 'Navegador PWA'}</span>
                      {u.precision_m !== null && <span>· ±{Math.round(u.precision_m)} m</span>}
                      {u.bateria_pct !== null && <span>· Bat. {u.bateria_pct}%</span>}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarUnidadesGps(true);
                          centrarEn(u.latitud, u.longitud, 16);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#bde0cb] bg-white px-2 py-1 text-[11px] font-bold text-[#1c6b42] hover:bg-[#e5f6ec]"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>Ubicar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void consultarRecorrido(u.unidad_id)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#bfdbfe] bg-[#eff6ff] px-2 py-1 text-[11px] font-bold text-[#1d4ed8] hover:bg-[#dbeafe]"
                      >
                        <Route className="h-3 w-3" />
                        <span>Ver recorrido</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Consulta de historial de recorrido */}
          <div className="p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1d4ed8]">
              <History className="h-3.5 w-3.5" />
              <span>Historial de recorrido</span>
            </div>

            <div className="space-y-2.5">
              <div>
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

              <div className="grid grid-cols-2 gap-2">
                <div>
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
                    <option value="4h">Últimas 4 h</option>
                    <option value="12h">Últimas 12 h</option>
                  </select>
                </div>

                {histRango === 'dia' && (
                  <div>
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
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void consultarRecorrido()}
                  disabled={histLoading || !histUnidadId}
                  className="bcbm-btn bcbm-btn-primary flex-1 text-xs"
                >
                  {histLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Route className="h-3.5 w-3.5" />
                  )}
                  <span>Trazar ruta</span>
                </button>
                {rutaActiva && (
                  <>
                    <button
                      type="button"
                      onClick={descargarCsvRecorrido}
                      title="Descargar recorrido en CSV"
                      className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setRutaActiva(null);
                        setPlaybackIdx(null);
                      }}
                      title="Limpiar recorrido del mapa"
                      className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {rutaActiva && (
              <div className="rounded-lg border border-[#c4daf8] bg-[#f5f9ff] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#1d4ed8] px-2 py-0.5 font-display text-xs font-bold text-white">
                    {rutaActiva.codigoUnidad}
                  </span>
                  <span className="text-[11px] font-semibold text-[#546470]">
                    {rutaActiva.resumen.totalPuntos} puntos GPS
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded bg-white p-1.5 border border-[#dce8fa]">
                    <div className="text-[10px] text-[#697580]">Distancia</div>
                    <div className="font-bold text-[#20282f]">{rutaActiva.resumen.distanciaKm} km</div>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-[#dce8fa]">
                    <div className="text-[10px] text-[#697580]">Vel. máx</div>
                    <div className="font-bold text-[#20282f]">{rutaActiva.resumen.velocidadMaxKmh} km/h</div>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-[#dce8fa]">
                    <div className="text-[10px] text-[#697580]">Duración</div>
                    <div className="font-bold text-[#20282f]">
                      {formatearDuracionRuta(rutaActiva.resumen.duracionSegundos)}
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-[#546470]">
                  Usa la barra inferior del mapa para reproducir la ruta paso a paso o haz zoom libremente.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HOSPITALES H-1 A H-20 */}
      {panelTab === 'hospitales' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-[#edf0f3] bg-[#fafbfc] p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8 text-xs"
                placeholder="Buscar H-8, Militar, Lenín…"
                value={buscarHospital}
                onChange={(e) => setBuscarHospital(e.target.value)}
              />
            </div>
          </div>
          <div className="flex-1 divide-y divide-[#edf0f3] overflow-y-auto overscroll-contain">
            {hospitalesFiltrados.map((h) => {
              const enMapa = h.latitud !== null && h.longitud !== null;
              return (
                <div key={h.codigo} className="p-3 hover:bg-[#f8fafc] text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                        enMapa ? 'bg-[#0f4c81] text-white' : 'bg-[#5a6a77] text-white'
                      }`}
                    >
                      {enMapa && <span className="text-[#fca5a5]">+</span>}
                      {h.codigo}
                    </span>
                    <span className="text-[10px] font-semibold text-[#697580]">
                      {h.distrito ?? 'Código radial'}
                    </span>
                  </div>
                  <div className="mt-1 font-semibold text-[#20282f]">{h.nombre}</div>
                  {h.nota && <div className="text-[11px] text-[#697580]">{h.nota}</div>}
                  {enMapa && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarHospitales(true);
                          centrarEn(h.latitud!, h.longitud!, 16);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#cde0f5] bg-[#edf5fc] px-2 py-0.5 text-[11px] font-bold text-[#0f4c81] hover:bg-[#dcebfa]"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>Ver en mapa</span>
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
      )}

      {/* TAB 4: HIDRANTES */}
      {panelTab === 'hidrantes' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-[#edf0f3] bg-[#fafbfc] p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setModoMarcarHidrante((v) => !v);
                  if (mapaExpandido) setPanelDrawerAbierto(false);
                }}
                className={`flex-1 bcbm-btn text-xs py-1.5 ${
                  modoMarcarHidrante ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'
                }`}
              >
                <Droplets className="h-3.5 w-3.5" />
                <span>{modoMarcarHidrante ? 'Clic en mapa…' : 'Marcar en mapa'}</span>
              </button>
              <button
                type="button"
                onClick={() => abrirModalHidrante(null)}
                className="bcbm-btn bcbm-btn-primary text-xs py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo</span>
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8 text-xs"
                placeholder="Buscar código o barrio…"
                value={buscarHidrante}
                onChange={(e) => setBuscarHidrante(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-[#edf0f3] overflow-y-auto overscroll-contain">
            {hidrantesFiltrados.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#697580]">
                {hidrantes.length === 0
                  ? 'Aún no hay hidrantes registrados. Usa "Marcar en mapa" o "Nuevo".'
                  : 'No hay hidrantes que coincidan con la búsqueda.'}
              </div>
            ) : (
              hidrantesFiltrados.map((h) => (
                <div key={h.id} className="p-3 hover:bg-[#f8fafc] text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#20282f]">{h.codigo}</span>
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
                  </div>
                  <div className="text-[#42505b]">{h.ubicacion}</div>
                  {h.referencia && (
                    <div className="text-[11px] text-[#697580]">Ref: {h.referencia}</div>
                  )}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarHidrantes(true);
                        centrarEn(h.latitud, h.longitud, 16);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#cde6d7] bg-[#effaf3] px-2 py-0.5 text-[11px] font-bold text-[#15803d] hover:bg-[#dcf4e5]"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>Ver en mapa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModalHidrante(h)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                    >
                      <span>Editar</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3.5">
      {/* Encabezado compacto estilo centro de mando */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e0e6ec] bg-white px-4 py-3.5 shadow-2xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#651a21] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#f8d778]">
              Cabina BCBM
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#20282f] leading-tight">
              Mapa Operativo de Managua
            </h1>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 ${
                ubicacionesUnidades.length > 0
                  ? 'bg-[#eaf7ef] text-[#1c6b42] border border-[#bde0cb]'
                  : 'bg-[#f3f5f7] text-[#697580] border border-[#e2e7ec]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  ubicacionesUnidades.length > 0 ? 'bg-[#1f8a52] animate-pulse' : 'bg-[#94a3b8]'
                }`}
              />
              {ubicacionesUnidades.length} GPS en vivo
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#f2c6c9] bg-[#fdf2f3] px-2.5 py-0.5 text-[#9b1c24]">
              <Flame className="h-3 w-3" />
              {conCoord.length}/{emergencias.length} emergencias
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d6e4f0] bg-[#f2f7fc] px-2.5 py-0.5 text-[#0f4c81]">
              <Building2 className="h-3 w-3" />
              {hospitalesConGps} hospitales
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d2eadc] bg-[#f4fbf7] px-2.5 py-0.5 text-[#15803d]">
              <Droplets className="h-3 w-3" />
              {hidrantesOperativos}/{hidrantes.length} hidrantes
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/rastreo"
            className="bcbm-btn bcbm-btn-secondary border-[#bde0cb] bg-[#f4fbf7] text-[#1c6b42] hover:bg-[#e5f6ec] text-xs"
            title="Transmitir GPS en vivo desde este teléfono o dispositivo"
          >
            <Radio className="h-3.5 w-3.5 text-[#1f8a52]" />
            <span>Transmitir GPS</span>
          </Link>
          <button
            type="button"
            onClick={() => setMapaExpandido(true)}
            className="bcbm-btn bcbm-btn-primary text-xs"
            title="Abrir el mapa en pantalla completa interactiva"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Expandir mapa</span>
          </button>
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={loading}
            className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs"
            aria-label="Actualizar mapa"
            title="Actualizar datos del mapa"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Espacio de trabajo principal: Mapa grande + Panel lateral unificado */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Contenedor del Mapa (mismo árbol React al expandir para NO perder zoom/estado) */}
        <div className="lg:col-span-8 xl:col-span-9">
          <div
            className={
              mapaExpandido
                ? 'fixed inset-0 z-[45] h-[100dvh] w-screen bg-[#0f172a]'
                : 'relative h-[480px] sm:h-[580px] lg:h-[680px] w-full overflow-hidden rounded-2xl border border-[#d4dce3] bg-[#eef2f5] shadow-sm'
            }
          >
            {/* Lienzo Leaflet */}
            <div className="relative h-full w-full z-0">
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
                expandido={mapaExpandido}
                focusCoord={focusCoord}
                onMapClick={(lat, lon) => abrirModalHidrante(null, { lat, lon })}
                onEditarHidrante={(h) => abrirModalHidrante(h)}
              />
            </div>

            {/* HUD SUPERIOR: Barra rápida de Distritos (izq) + Estilo, Pantalla completa y Herramientas (der) */}
            <div className="pointer-events-none absolute left-3 top-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2">
              <div className="pointer-events-auto flex max-w-full sm:max-w-[54%] flex-wrap items-center gap-1.5">
                {mapaExpandido && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#651a21]/95 px-3 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-md">
                    <MapPin className="h-3.5 w-3.5 text-[#f8d778]" />
                    <span className="hidden sm:inline">BCBM · Mapa Operativo</span>
                    <span className="sm:hidden">BCBM</span>
                  </div>
                )}

                <div className="flex items-center gap-0.5 overflow-x-auto rounded-xl border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md max-w-full">
                  <button
                    type="button"
                    onClick={() => centrarEn(12.134, -86.268, 12)}
                    className="shrink-0 rounded-lg bg-[#f1f5f9] px-2 py-1 text-[11px] font-bold text-[#34414c] hover:bg-[#e2e8f0]"
                  >
                    Managua
                  </button>
                  {DISTRITOS_LISTA.map((d) => (
                    <button
                      key={d.numero}
                      type="button"
                      onClick={() => centrarEn(d.labelLat, d.labelLon, 13)}
                      style={{ color: d.color }}
                      title={`Enfocar ${d.nombre}`}
                      className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-extrabold hover:bg-[#f1f5f9]"
                    >
                      D-{d.numero}
                    </button>
                  ))}
                </div>
              </div>

              {/* Columna derecha: Selector de estilo + Pantalla completa + Herramientas rápidas debajo */}
              <div className="flex flex-col items-end gap-2 ml-auto">
                <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
                  <div
                    className="flex items-center gap-0.5 rounded-xl border border-black/10 bg-white/95 p-1 shadow-md backdrop-blur-md"
                    role="group"
                    aria-label="Estilo de mapa base"
                  >
                    {ESTILOS_MAPA.map(({ id, label, shortLabel, icon: Icon }) => {
                      const active = estiloMapa === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setEstiloMapa(id)}
                          title={label}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'bg-[#651a21] text-white shadow-xs'
                              : 'text-[#34414c] hover:bg-[#edf1f5]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="hidden md:inline">{label}</span>
                          <span className="hidden sm:inline md:hidden">{shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {mapaExpandido && (
                    <button
                      type="button"
                      onClick={() => setPanelDrawerAbierto((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-md backdrop-blur-md transition-colors ${
                        panelDrawerAbierto
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-black/10 bg-white/95 text-[#20282f] hover:bg-white'
                      }`}
                      title="Abrir panel de emergencias, GPS, rutas, hospitales e hidrantes"
                    >
                      {panelDrawerAbierto ? (
                        <PanelRightClose className="h-4 w-4" />
                      ) : (
                        <PanelRightOpen className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">Panel</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMapaExpandido((v) => {
                        if (v) setPanelDrawerAbierto(false);
                        return !v;
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-md backdrop-blur-md transition-colors ${
                      mapaExpandido
                        ? 'border-[#b8242c] bg-[#b8242c] text-white hover:bg-[#991b22]'
                        : 'border-black/10 bg-white/95 text-[#20282f] hover:bg-white'
                    }`}
                    title={
                      mapaExpandido
                        ? 'Salir de pantalla completa (Esc)'
                        : 'Ver mapa en pantalla completa'
                    }
                  >
                    {mapaExpandido ? (
                      <>
                        <Minimize2 className="h-4 w-4" />
                        <span className="hidden sm:inline">Salir</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-4 w-4" />
                        <span className="hidden sm:inline">Agrandar</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Herramientas rápidas verticales debajo de la barra superior derecha (sin solapamientos) */}
                <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setCapasAbiertas((v) => !v)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-md backdrop-blur-md transition-colors ${
                        capasAbiertas
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-black/10 bg-white/95 text-[#20282f] hover:bg-white'
                      }`}
                      title="Mostrar u ocultar capas del mapa"
                      aria-label="Capas del mapa"
                    >
                      <Layers className="h-4 w-4" />
                    </button>

                    {capasAbiertas && (
                      <div className="absolute right-11 top-0 w-60 rounded-xl border border-[#d8dfe5] bg-white/98 p-3 text-xs shadow-xl backdrop-blur-md">
                        <div className="mb-2 flex items-center justify-between border-b border-[#edf0f3] pb-1.5">
                          <span className="font-display text-xs font-bold text-[#20282f]">
                            Capas visibles
                          </span>
                          <button
                            type="button"
                            onClick={() => setCapasAbiertas(false)}
                            className="rounded p-0.5 text-[#697580] hover:bg-[#edf1f5]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="space-y-2">
                          <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={mostrarUnidadesGps}
                                onChange={(e) => setMostrarUnidadesGps(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#15803d]"
                              />
                              Unidades GPS en vivo
                            </span>
                            <span className="text-[10px] font-mono text-[#697580]">
                              {ubicacionesUnidades.length}
                            </span>
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={mostrarDistritos}
                                onChange={(e) => setMostrarDistritos(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#2563eb]"
                              />
                              Distritos I–VII
                            </span>
                            <span className="text-[10px] font-mono text-[#697580]">7</span>
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={mostrarHospitales}
                                onChange={(e) => setMostrarHospitales(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#0f4c81]"
                              />
                              Hospitales (H-1..H-19)
                            </span>
                            <span className="text-[10px] font-mono text-[#697580]">
                              {hospitalesConGps}
                            </span>
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={mostrarHidrantes}
                                onChange={(e) => setMostrarHidrantes(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#15803d]"
                              />
                              Hidrantes
                            </span>
                            <span className="text-[10px] font-mono text-[#697580]">
                              {hidrantes.length}
                            </span>
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={mostrarEstacion}
                                onChange={(e) => setMostrarEstacion(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#651a21]"
                              />
                              Estación BCBM (MTI)
                            </span>
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 border-t border-[#edf0f3] pt-2 font-semibold text-[#34414c]">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={incluirCerradas}
                                onChange={(e) => setIncluirCerradas(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#b8242c]"
                              />
                              Emergencias cerradas
                            </span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      centrarEn(BCBM_ESTACION_CENTRAL.latitud, BCBM_ESTACION_CENTRAL.longitud, 16)
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-white/95 text-[#651a21] shadow-md backdrop-blur-md hover:bg-white"
                    title="Centrar en Estación Central BCBM (contiguo al MTI)"
                    aria-label="Centrar en Estación BCBM"
                  >
                    <Crosshair className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setModoMarcarHidrante((v) => !v)}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-md backdrop-blur-md transition-colors ${
                      modoMarcarHidrante
                        ? 'border-[#b45309] bg-[#f59e0b] text-white'
                        : 'border-black/10 bg-white/95 text-[#15803d] hover:bg-white'
                    }`}
                    title="Marcar un nuevo hidrante haciendo clic en el mapa"
                    aria-label="Marcar hidrante en mapa"
                  >
                    <Droplets className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => abrirModalHidrante(null)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-white/95 text-[#20282f] shadow-md backdrop-blur-md hover:bg-white"
                    title="Registrar nuevo hidrante manualmente"
                    aria-label="Nuevo hidrante"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Banner flotante si está activo el modo marcar hidrante */}
            {modoMarcarHidrante && (
              <div className="pointer-events-auto absolute bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-[#e6be5c] bg-[#fff8e1]/95 px-4 py-1.5 text-xs font-bold text-[#7a5410] shadow-lg backdrop-blur-md whitespace-nowrap">
                <Droplets className="h-3.5 w-3.5 shrink-0 text-[#b45309]" />
                <span>Haz clic en el mapa para ubicar el hidrante</span>
                <button
                  type="button"
                  onClick={() => setModoMarcarHidrante(false)}
                  className="rounded-full bg-[#7a5410]/15 p-0.5 hover:bg-[#7a5410]/25"
                  aria-label="Cancelar marcado de hidrante"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* HUD INFERIOR: Unidades en vivo + Reproductor flotante de ruta */}
            <div className="pointer-events-none absolute bottom-3 left-3 right-14 z-20 flex flex-col items-start gap-2">
              {ubicacionesUnidades.length > 0 && !rutaActiva && (
                <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-black/10 bg-white/92 px-2.5 py-1.5 shadow-md backdrop-blur-md">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#15803d]">
                    <Truck className="h-3 w-3" />
                    En vivo:
                  </span>
                  {ubicacionesUnidades.map((u) => (
                    <div key={u.unidad_id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarUnidadesGps(true);
                          centrarEn(u.latitud, u.longitud, 16);
                        }}
                        className="inline-flex items-center gap-1 rounded-l-full border border-[#bde0cb] bg-[#eaf7ef] px-2 py-0.5 text-[11px] font-bold text-[#1c6b42] hover:bg-[#d7f0e0]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#1f8a52] animate-pulse" />
                        <span>{u.unidad_codigo}</span>
                        {u.velocidad_kmh !== null && (
                          <span className="font-mono text-[10px] opacity-80">
                            {u.velocidad_kmh} km/h
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void consultarRecorrido(u.unidad_id)}
                        title={`Ver recorrido de ${u.unidad_codigo}`}
                        className="inline-flex items-center gap-0.5 rounded-r-full border border-l-0 border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8] hover:bg-[#dbeafe]"
                      >
                        <Route className="h-2.5 w-2.5" />
                        <span>Ruta</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {rutaActiva && (
                <div className="pointer-events-auto w-full max-w-2xl rounded-xl border border-[#bfdbfe] bg-white/95 p-2.5 shadow-xl backdrop-blur-md text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#1d4ed8] px-2 py-0.5 font-display text-xs font-bold text-white">
                        {rutaActiva.codigoUnidad}
                      </span>
                      <span className="font-bold text-[#20282f]">
                        {rutaActiva.resumen.distanciaKm} km
                      </span>
                      <span className="text-[#546470]">
                        · Máx <strong>{rutaActiva.resumen.velocidadMaxKmh} km/h</strong>
                      </span>
                      <span className="text-[#546470]">
                        · <strong>{formatearDuracionRuta(rutaActiva.resumen.duracionSegundos)}</strong>
                      </span>
                      <span className="hidden sm:inline text-[#697580]">
                        ({rutaActiva.resumen.totalPuntos} pts)
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={descargarCsvRecorrido}
                        className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
                        title="Descargar recorrido en CSV"
                      >
                        <Download className="h-3 w-3" />
                        <span className="hidden sm:inline">CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setRutaActiva(null);
                          setPlaybackIdx(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#d8dfe5] bg-white px-2 py-1 text-[11px] font-semibold text-[#697580] hover:bg-[#fef2f2] hover:text-[#b8242c]"
                        title="Cerrar recorrido"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {rutaActiva.puntos.length >= 2 && playbackIdx !== null && (
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 border-t border-[#e6effc] pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!playing && playbackIdx >= rutaActiva.puntos.length - 1) {
                            setPlaybackIdx(0);
                          }
                          setPlaying((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1d4ed8] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1e40af]"
                      >
                        {playing ? (
                          <Pause className="h-3 w-3" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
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
                        className="flex-1 min-w-[120px] accent-[#1d4ed8]"
                      />
                      {(() => {
                        const pt = rutaActiva.puntos[playbackIdx];
                        if (!pt) return null;
                        return (
                          <div className="font-mono text-[11px] font-semibold text-[#20282f] whitespace-nowrap">
                            {formatearFechaHora(pt.registrado_en, '—', false)} ·{' '}
                            {pt.velocidad_kmh !== null ? `${pt.velocidad_kmh} km/h` : '0 km/h'}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer lateral deslizable dentro del modo pantalla completa */}
            {mapaExpandido && panelDrawerAbierto && (
              <div className="pointer-events-auto absolute bottom-0 right-0 top-0 z-30 w-[370px] max-w-[92vw]">
                {renderPanelLateral(true)}
              </div>
            )}
          </div>
        </div>

        {/* Panel lateral unificado en vista normal */}
        <div className="lg:col-span-4 xl:col-span-3">{renderPanelLateral(false)}</div>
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

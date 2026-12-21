'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CloudSun,
  Droplets,
  Flame,
  History,
  Loader2,
  MapPin,
  Monitor,
  Package,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Timer,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/lib/api-client';
import {
  formatearCronometro,
  nivelAlertaCronometro,
  segundosDesdeManagua,
} from '@/lib/domain/cabina-helpers';
import {
  ESTADO_BOMBERO_LABELS,
  ESTADO_EMERGENCIA_LABELS,
  ESTADO_UNIDAD_LABELS,
  nombreTipoServicio,
  PRIORIDAD_LABELS,
  ROL_LABELS,
} from '@/lib/domain/constants';
import {
  ahoraManaguaIso,
  diaCorto,
  fechaCompletaManagua,
  formatearFecha,
  formatearFechaHora,
  hoyManagua,
} from '@/lib/domain/datetime';
import type {
  EstadoEmergenciaDb,
  EstadoUnidad,
  InicioResumen,
  PrioridadEmergencia,
} from '@/lib/domain/types';
import { useCabinaRealtime, useLiveTick } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

const ESTADO_UNIDAD_COLORS: Record<EstadoUnidad, string> = {
  DISPONIBLE: '#1f8a52',
  EN_EMERGENCIA: '#b8242c',
  EN_SERVICIO: '#2563eb',
  MANTENIMIENTO: '#d97706',
};

const ESTADO_UNIDAD_STYLE: Record<
  EstadoUnidad,
  { card: string; dot: string; label: string }
> = {
  DISPONIBLE: {
    card: 'border-[#c6e6d4] bg-[#f4fbf7] hover:border-[#1f8a52]',
    dot: 'bg-[#1f8a52]',
    label: 'text-[#1c6b42]',
  },
  EN_EMERGENCIA: {
    card: 'border-[#f1c4c7] bg-[#fff5f5] hover:border-[#b8242c]',
    dot: 'bg-[#b8242c] animate-pulse',
    label: 'text-[#9d1b23]',
  },
  EN_SERVICIO: {
    card: 'border-[#c4daf8] bg-[#f4f8ff] hover:border-[#2563eb]',
    dot: 'bg-[#2563eb]',
    label: 'text-[#1d4ed8]',
  },
  MANTENIMIENTO: {
    card: 'border-[#f2daa4] bg-[#fffaf0] hover:border-[#d97706]',
    dot: 'bg-[#d97706]',
    label: 'text-[#9a630a]',
  },
};

const NOVEDAD_CAT_LABELS: Record<string, string> = {
  LLAMADA_INFORMATIVA: 'Llamada informativa',
  FALSA_LLAMADA: 'Falsa llamada',
  PRUEBA_RADIO: 'Prueba de radio',
  HIDRANTE: 'Hidrante',
  NOVEDAD_ESTACION: 'Novedad de estación',
  OTRO: 'Otro',
};

function tonoEmergenciaDashboard(estado: EstadoEmergenciaDb): 'ok' | 'warning' | 'danger' {
  if (estado === 'CERRADA') return 'ok';
  if (estado === 'REPORTADA') return 'warning';
  return 'danger';
}

function colorDotPrioridad(prioridad: PrioridadEmergencia | null, estado: EstadoEmergenciaDb): string {
  if (estado === 'CERRADA') return 'bg-[#94a3b8]';
  if (prioridad === 'CRITICA') return 'bg-[#b8242c]';
  if (prioridad === 'ALTA') return 'bg-[#d97706]';
  if (prioridad === 'MEDIA') return 'bg-[#2563eb]';
  return 'bg-[#1f8a52]';
}

function porcentaje(parte: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parte / total) * 100);
}

export function InicioView({ inicial }: { inicial: InicioResumen }) {
  const [datos, setDatos] = useState<InicioResumen>(inicial);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtroFlota, setFiltroFlota] = useState<'TODAS' | 'DISPONIBLE' | 'FUERA' | 'MANTENIMIENTO'>('TODAS');

  const [clima, setClima] = useState('Consulta el clima actual en Managua');
  const [climaNota, setClimaNota] = useState('Fuente: Open-Meteo · Bajo demanda');
  const [cargandoClima, setCargandoClima] = useState(false);
  const [ultimaActualizacion, setUltimaActualizacion] = useState<string | null>(null);

  const ahoraMs = useLiveTick(true, 1000);
  const relojIso = useMemo(() => {
    void ahoraMs;
    return ahoraManaguaIso();
  }, [ahoraMs]);
  const horaActual = relojIso.slice(11, 19);
  const fechaLarga = useMemo(() => {
    void ahoraMs;
    return fechaCompletaManagua();
  }, [ahoraMs]);
  const hoyIso = useMemo(() => hoyManagua(), []);

  const actualizar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError(null);
    try {
      const fresh = await apiFetch<InicioResumen>('/api/inicio');
      setDatos(fresh);
      setUltimaActualizacion(ahoraManaguaIso().slice(11, 16));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el resumen.');
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useCabinaRealtime({
    tablas: ['emergencia', 'salida_unidad', 'unidad', 'bombero', 'turno_guardia', 'libro_novedad'],
    enabled: datos.institucional,
    onChange: () => {
      void actualizar(true);
    },
  });

  useEffect(() => {
    setUltimaActualizacion(ahoraManaguaIso().slice(11, 16));
  }, []);

  async function actualizarClima() {
    if (cargandoClima) return;
    setCargandoClima(true);
    setClimaNota('Consultando Open-Meteo…');
    try {
      const res = await apiFetch<{ texto: string }>('/api/clima');
      setClima(res.texto);
      setClimaNota(`Actualizado a las ${ahoraManaguaIso().slice(11, 16)} · Open-Meteo`);
    } catch {
      setClimaNota('No se pudo consultar el clima en este momento.');
    } finally {
      setCargandoClima(false);
    }
  }

  // Derivados institucionales
  const emergenciasActivas = datos.emergenciasActivas ?? 0;
  const emergenciasHoy = datos.emergenciasHoy ?? 0;
  const unidadesDisp = datos.unidadesDisponibles ?? 0;
  const unidadesTotal = datos.unidadesTotal ?? 0;
  const personalDisp = datos.personalDisponible ?? 0;
  const personalActivo = datos.personalActivo ?? 0;
  const piezasInv = datos.piezasInventario ?? 0;
  const piezasRep = datos.piezasReparacion ?? 0;
  const salidasActivas = useMemo(() => datos.salidasActivas ?? [], [datos.salidasActivas]);
  const flota = useMemo(() => datos.flota ?? [], [datos.flota]);
  const novedades = useMemo(() => datos.novedadesRecientes ?? [], [datos.novedadesRecientes]);
  const mantenimientos = useMemo(() => datos.mantenimientos ?? [], [datos.mantenimientos]);
  const recientes = useMemo(() => datos.recientes ?? [], [datos.recientes]);

  const pctFlota = porcentaje(unidadesDisp, unidadesTotal);
  const pctPersonal = porcentaje(personalDisp, personalActivo);

  const semanaChart = useMemo(
    () =>
      (datos.emergenciasSemana ?? []).map((d) => ({
        dia: diaCorto(d.fecha),
        fecha: formatearFecha(d.fecha),
        cantidad: d.cantidad,
      })),
    [datos.emergenciasSemana],
  );
  const totalSemana = useMemo(
    () => semanaChart.reduce((acc, item) => acc + item.cantidad, 0),
    [semanaChart],
  );

  const flotaChart = useMemo(
    () =>
      (datos.estadoUnidades ?? [])
        .filter((u) => u.cantidad > 0)
        .map((u) => ({
          estado: u.estado,
          name: ESTADO_UNIDAD_LABELS[u.estado] ?? u.estado,
          value: u.cantidad,
          color: ESTADO_UNIDAD_COLORS[u.estado] ?? '#64748b',
        })),
    [datos.estadoUnidades],
  );

  const flotaFiltrada = useMemo(() => {
    if (filtroFlota === 'TODAS') return flota;
    if (filtroFlota === 'DISPONIBLE') return flota.filter((u) => u.estado === 'DISPONIBLE');
    if (filtroFlota === 'MANTENIMIENTO') return flota.filter((u) => u.estado === 'MANTENIMIENTO');
    return flota.filter((u) => u.estado === 'EN_EMERGENCIA' || u.estado === 'EN_SERVICIO');
  }, [flota, filtroFlota]);

  const conteoFlota = useMemo(() => {
    let disp = 0;
    let fuera = 0;
    let mant = 0;
    for (const u of flota) {
      if (u.estado === 'DISPONIBLE') disp++;
      else if (u.estado === 'MANTENIMIENTO') mant++;
      else fuera++;
    }
    return { disp, fuera, mant };
  }, [flota]);

  const mantVencidos = useMemo(
    () => mantenimientos.filter((m) => m.proximaFecha && m.proximaFecha < hoyIso).length,
    [mantenimientos, hoyIso],
  );

  const enAlertaOperativa = emergenciasActivas > 0 || salidasActivas.length > 0;

  // ===================== VISTA BOMBERO =====================
  if (!datos.institucional) {
    return (
      <div className="space-y-5">
        <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />

        {/* Hero personal BOMBERO */}
        <section className="relative overflow-hidden rounded-2xl border border-[#8e333b] bg-gradient-to-br from-[#59161c] via-[#751b24] to-[#8c202a] p-5 sm:p-7 text-white shadow-md">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-start gap-4 min-w-0">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-md">
                <Image
                  src="/images/logo-bcbm.png"
                  alt="Escudo BCBM"
                  width={56}
                  height={56}
                  className="h-full w-full object-contain"
                  priority
                />
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#edc773]">
                  <span>MI ESPACIO · BOMBEROS DE MANAGUA</span>
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold leading-tight text-white">
                  {datos.nombrePersonal || datos.username}
                </h1>
                <p className="mt-1 text-sm text-[#f0d6d9]">
                  {[
                    datos.rangoPersonal,
                    datos.companiaPersonal,
                    datos.escuadraPersonal ? `Escuadra ${datos.escuadraPersonal}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Personal institucional'}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      datos.estadoPersonal === 'DISPONIBLE'
                        ? 'bg-[#eaf7ef] text-[#1c6b42]'
                        : 'bg-[#fff3dc] text-[#8a5d16]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        datos.estadoPersonal === 'DISPONIBLE' ? 'bg-[#1f8a52]' : 'bg-[#d97706]'
                      }`}
                    />
                    {datos.estadoPersonal ? ESTADO_BOMBERO_LABELS[datos.estadoPersonal] : 'Disponible'}
                  </span>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#f5e3e5]">
                    {ROL_LABELS[datos.rol]}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 md:flex-col md:items-end">
              <div className="rounded-xl border border-white/15 bg-black/20 px-4 py-2.5 text-left md:text-right backdrop-blur-sm">
                <div
                  suppressHydrationWarning
                  className="flex items-center gap-1.5 font-mono text-2xl font-bold tracking-wider text-white"
                >
                  <Clock className="h-4 w-4 text-[#edc773]" />
                  <span>{horaActual}</span>
                </div>
                <div suppressHydrationWarning className="mt-0.5 text-[11px] text-[#e6c4c8]">
                  {fechaLarga}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void actualizar()}
                disabled={cargando}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>
          <p className="mt-4 border-t border-white/15 pt-3 text-xs text-[#e6c4c8]">
            Los paneles de cabina, despacho y reportes globales permanecen reservados para perfiles de
            administración y despacho.
          </p>
        </section>

        {/* Banner destacado de operación en escena */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/mi-salida"
            className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-[#b8242c] bg-[#fff5f6] p-4 shadow-xs transition-all hover:bg-[#fdecef]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#b8242c] text-white shadow-xs">
                <Radio className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold text-[#651a21]">
                  Mi salida activa
                </div>
                <div className="text-xs text-[#546470]">
                  Reportar llegada, estado por radio, subir fotos y llenar acta con firma táctil.
                </div>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#b8242c] transition-transform group-hover:translate-x-0.5" />
          </Link>

          <Link
            href="/rastreo"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[#bde0cb] bg-[#f4fbf7] p-4 shadow-xs transition-all hover:bg-[#e5f6ec]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1f8a52] text-white shadow-xs">
                <Truck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold text-[#1c6b42]">
                  GPS en vivo de unidad
                </div>
                <div className="text-xs text-[#546470]">
                  Transmitir la ubicación en tiempo real de tu unidad hacia el mapa de cabina.
                </div>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#1f8a52] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Accesos del bombero */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickModuleCard
            icon={Users}
            iconBg="bg-[#fdecee] text-[#9d1b23]"
            title="Mi ficha personal"
            desc="Consulta tu rango, compañía, escuadra y disponibilidad actual."
            href="/personal"
            cta="Ver mi ficha"
          />
          <QuickModuleCard
            icon={Truck}
            iconBg="bg-[#eaf7ef] text-[#1f6b40]"
            title="Unidades y dotación"
            desc="Revisa el estado de las unidades y el equipo asignado a bordo."
            href="/unidades"
            cta="Ver unidades"
          />
          <QuickModuleCard
            icon={Package}
            iconBg="bg-[#edf3fa] text-[#285a8c]"
            title="Inventario de equipos"
            desc="Consulta existencias operativas, asignadas y en reparación."
            href="/equipos"
            cta="Ver equipos"
          />
          <QuickModuleCard
            icon={Wrench}
            iconBg="bg-[#fff6df] text-[#9a630a]"
            title="Mantenimiento"
            desc="Revisa el historial de inspecciones y próximas revisiones."
            href="/mantenimiento"
            cta="Ver historial"
          />
        </div>

        {/* Clima Managua */}
        <ClimaCard
          clima={clima}
          climaNota={climaNota}
          cargando={cargandoClima}
          onRefresh={actualizarClima}
        />
      </div>
    );
  }

  // ===================== VISTA INSTITUCIONAL (ADMIN / DESPACHADOR) =====================
  return (
    <div className="space-y-5">
      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />

      {/* 1. HERO OPERATIVO DE CABINA */}
      <section className="relative overflow-hidden rounded-2xl border border-[#8e333b] bg-gradient-to-br from-[#59161c] via-[#751b24] to-[#8f212b] text-white shadow-md">
        <div className="h-1 w-full bg-gradient-to-r from-[#e3b447] via-[#f4d482] to-[#e3b447]" />
        <div className="p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            {/* Identidad + saludo + estado operativo */}
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md">
                <Image
                  src="/images/logo-bcbm.png"
                  alt="Escudo BCBM"
                  width={48}
                  height={48}
                  className="h-full w-full object-contain"
                  priority
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#edc773]">
                    CENTRO DE OPERACIONES · BCBM MANAGUA
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      enAlertaOperativa
                        ? 'bg-[#fff2d6] text-[#8a4c00]'
                        : 'bg-[#1c5c39] text-[#bbf7d0] border border-[#2f8556]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        enAlertaOperativa ? 'bg-[#d97706] animate-ping' : 'bg-[#4ade80]'
                      }`}
                    />
                    {enAlertaOperativa
                      ? `${emergenciasActivas} emerg. · ${salidasActivas.length} ${salidasActivas.length === 1 ? 'unidad fuera' : 'unidades fuera'}`
                      : 'Estación en apresto normal'}
                  </span>
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Hola, {datos.username}
                </h1>
                <p suppressHydrationWarning className="mt-0.5 text-xs sm:text-sm text-[#f0d6d9]">
                  {fechaLarga}
                  {ultimaActualizacion ? ` · Sincronizado ${ultimaActualizacion}` : ''}
                </p>
              </div>
            </div>

            {/* Reloj en vivo + Guardia activa */}
            <div className="flex flex-wrap items-stretch gap-2.5">
              <Link
                href="/guardia"
                className="flex flex-col justify-center rounded-xl border border-white/15 bg-black/20 px-3.5 py-2 transition-colors hover:bg-black/30"
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#edc773]">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Guardia de turno</span>
                </div>
                {datos.turnoActivo ? (
                  <div className="mt-0.5 font-display text-base font-bold text-white">
                    Escuadra {datos.turnoActivo.escuadra}{' '}
                    <span className="text-xs font-semibold text-[#8be0ae]">
                      · {datos.turnoActivo.presentesCount} presentes
                    </span>
                  </div>
                ) : (
                  <div className="mt-0.5 text-xs font-semibold text-[#fde68a]">
                    Sin pase de lista → Iniciar
                  </div>
                )}
              </Link>

              <div className="flex flex-col justify-center rounded-xl border border-white/15 bg-black/25 px-4 py-2 text-right">
                <div
                  suppressHydrationWarning
                  className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-white"
                >
                  {horaActual}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#e2bfc3]">
                  Hora Managua
                </div>
              </div>
            </div>
          </div>

          {/* Barra de acciones directas en 1 clic */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
            <Link
              href="/emergencias"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#651a21] shadow-sm transition-colors hover:bg-[#fdf2f3]"
            >
              <Plus className="h-4 w-4 text-[#b8242c]" />
              <span>Nueva emergencia</span>
            </Link>
            <Link
              href="/despacho"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3b447]/70 bg-[#8e252f] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#9e2b36]"
            >
              <Radio className="h-3.5 w-3.5 text-[#edc773]" />
              <span>Despacho en vivo</span>
            </Link>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <MapPin className="h-3.5 w-3.5 text-[#edc773]" />
              <span>Mapa operativo</span>
            </Link>
            <Link
              href="/pantalla"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <Monitor className="h-3.5 w-3.5 text-[#edc773]" />
              <span>Pantalla TV</span>
            </Link>
            <button
              type="button"
              onClick={() => void actualizar()}
              disabled={cargando}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. FRANJA DE ATENCIÓN INMEDIATA (solo si hay alertas) */}
      {(enAlertaOperativa || piezasRep > 0 || mantVencidos > 0 || !datos.turnoActivo) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e2e7eb] bg-white px-4 py-2.5 text-xs shadow-xs">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#64727d] mr-1">
            <AlertTriangle className="h-3.5 w-3.5 text-[#d97706]" />
            Atención:
          </span>
          {emergenciasActivas > 0 && (
            <Link
              href="/emergencias"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f2c2c6] bg-[#fff1f2] px-3 py-1 font-bold text-[#9d1b23] hover:bg-[#ffe3e6]"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>
                {emergenciasActivas} {emergenciasActivas === 1 ? 'emergencia abierta' : 'emergencias abiertas'}
              </span>
            </Link>
          )}
          {salidasActivas.length > 0 && (
            <Link
              href="/despacho"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c4daf8] bg-[#eff6ff] px-3 py-1 font-bold text-[#1d4ed8] hover:bg-[#dbeafe]"
            >
              <Radio className="h-3.5 w-3.5" />
              <span>
                {salidasActivas.length} {salidasActivas.length === 1 ? 'unidad desplegada' : 'unidades desplegadas'}
              </span>
            </Link>
          )}
          {(piezasRep > 0 || mantVencidos > 0) && (
            <Link
              href="/mantenimiento"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f0d8a1] bg-[#fff9e8] px-3 py-1 font-bold text-[#9a630a] hover:bg-[#fef0cc]"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>
                {piezasRep > 0 ? `${piezasRep} en reparación` : ''}
                {piezasRep > 0 && mantVencidos > 0 ? ' · ' : ''}
                {mantVencidos > 0 ? `${mantVencidos} mant. vencidos` : ''}
              </span>
            </Link>
          )}
          {!datos.turnoActivo && (
            <Link
              href="/guardia"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d8dfe5] bg-[#f8f9fb] px-3 py-1 font-semibold text-[#42505b] hover:bg-[#edf1f4]"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#651a21]" />
              <span>Pase de lista de guardia pendiente</span>
            </Link>
          )}
        </div>
      )}

      {/* 3. 4 INDICADORES CLAVE CON BARRAS DE DISPONIBILIDAD */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Emergencias */}
        <Link
          href="/emergencias"
          className={`bcbm-card group flex flex-col justify-between p-4 sm:p-5 transition-all hover:shadow-md ${
            emergenciasActivas > 0 ? 'border-[#efb8bd] hover:border-[#b8242c]' : 'hover:border-[#b8242c]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64727d]">
                Emergencias activas
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span
                  className={`font-display text-4xl font-bold ${
                    emergenciasActivas > 0 ? 'text-[#b8242c]' : 'text-[#20282f]'
                  }`}
                >
                  {emergenciasActivas.toLocaleString('es-NI')}
                </span>
                <span className="rounded-full bg-[#f5f7f9] px-2 py-0.5 text-[11px] font-semibold text-[#546470]">
                  Hoy: {emergenciasHoy}
                </span>
              </div>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff0f1] text-[#b8242c]">
              <Flame className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#edf0f3] pt-2.5 text-xs text-[#697580]">
            <span>
              {(datos.otrosServiciosActivos ?? 0) > 0
                ? `+ ${datos.otrosServiciosActivos} otro(s) servicio(s) fuera`
                : 'Pendientes y en proceso'}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#b8242c] transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        {/* KPI 2: Flota disponible */}
        <Link
          href="/unidades"
          className="bcbm-card group flex flex-col justify-between p-4 sm:p-5 transition-all hover:border-[#1f8a52] hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64727d]">
                Flota disponible
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold text-[#20282f]">
                  {unidadesDisp}
                  <span className="text-xl font-semibold text-[#89949e]">/{unidadesTotal}</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    pctFlota >= 70
                      ? 'bg-[#eaf7ef] text-[#1c6b42]'
                      : pctFlota >= 40
                        ? 'bg-[#fff6df] text-[#9a630a]'
                        : 'bg-[#fff0f1] text-[#b8242c]'
                  }`}
                >
                  {pctFlota}%
                </span>
              </div>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf7ef] text-[#1f8a52]">
              <Truck className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#edf1f4]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  pctFlota >= 70 ? 'bg-[#1f8a52]' : pctFlota >= 40 ? 'bg-[#d97706]' : 'bg-[#b8242c]'
                }`}
                style={{ width: `${Math.min(100, pctFlota)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#697580]">
              <span>
                {conteoFlota.fuera} fuera · {conteoFlota.mant} en mant.
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#1f8a52] transition-transform group-hover:translate-x-0.5" />
            </div>
          </div>
        </Link>

        {/* KPI 3: Personal disponible */}
        <Link
          href="/personal"
          className="bcbm-card group flex flex-col justify-between p-4 sm:p-5 transition-all hover:border-[#285a8c] hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64727d]">
                Personal disponible
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold text-[#20282f]">
                  {personalDisp}
                  <span className="text-xl font-semibold text-[#89949e]">/{personalActivo}</span>
                </span>
                <span className="rounded-full bg-[#edf4fc] px-2 py-0.5 text-[11px] font-bold text-[#285a8c]">
                  {pctPersonal}%
                </span>
              </div>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf4fc] text-[#285a8c]">
              <Users className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#edf1f4]">
              <div
                className="h-full rounded-full bg-[#285a8c] transition-all duration-500"
                style={{ width: `${Math.min(100, pctPersonal)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#697580]">
              <span>
                {datos.turnoActivo
                  ? `Guardia Esc. ${datos.turnoActivo.escuadra}: ${datos.turnoActivo.presentesCount} presentes`
                  : 'Bomberos activos disponibles'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#285a8c] transition-transform group-hover:translate-x-0.5" />
            </div>
          </div>
        </Link>

        {/* KPI 4: Inventario y Taller */}
        <Link
          href="/equipos"
          className={`bcbm-card group flex flex-col justify-between p-4 sm:p-5 transition-all hover:shadow-md ${
            piezasRep > 0 ? 'border-[#eed9a3] hover:border-[#d97706]' : 'hover:border-[#651a21]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64727d]">
                Inventario operativo
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold text-[#20282f]">
                  {piezasInv.toLocaleString('es-NI')}
                </span>
                <span className="text-xs font-semibold text-[#697580]">piezas</span>
              </div>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff6df] text-[#9a630a]">
              <Package className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#edf0f3] pt-2.5 text-xs">
            <span className={piezasRep > 0 ? 'font-bold text-[#9a630a]' : 'text-[#697580]'}>
              {piezasRep > 0
                ? `${piezasRep} en reparación · ${mantenimientos.length} próx.`
                : `${mantenimientos.length} revisiones en 30 días`}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#9a630a] transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      </div>

      {/* 4. OPERACIÓN EN VIVO: UNIDADES EN MOVIMIENTO + TABLERO VISUAL DE FLOTA */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Izquierda: Unidades fuera con cronómetro en vivo */}
        <div className="bcbm-card flex flex-col p-4 sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff0f1] text-[#b8242c]">
                <Radio className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#20282f]">
                  Unidades en movimiento
                </h2>
                <p className="text-xs text-[#697580]">
                  Seguimiento en tiempo real de salidas activas
                </p>
              </div>
            </div>
            <Link
              href="/despacho"
              className="inline-flex items-center gap-1 rounded-md bg-[#f8f9fb] px-2.5 py-1 text-xs font-bold text-[#a3242d] hover:bg-[#fce8e9]"
            >
              <span>Ir a Despacho</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {salidasActivas.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf7ef] text-[#1f8a52]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="mt-3 font-display text-base font-bold text-[#20282f]">
                Todas las unidades están en estación
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#697580]">
                {unidadesDisp} de {unidadesTotal} unidades disponibles para despacho inmediato.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link href="/emergencias" className="bcbm-btn bcbm-btn-primary text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Registrar emergencia</span>
                </Link>
                <Link href="/servicios" className="bcbm-btn bcbm-btn-secondary text-xs">
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>Otros servicios</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5">
              {salidasActivas.map((s) => {
                const enEscena = !s.esOtroServicio && Boolean(s.llegada);
                const segs = segundosDesdeManagua(enEscena ? s.llegada : s.salida, ahoraMs);
                const alerta = nivelAlertaCronometro({
                  enEscena,
                  segundos: segs,
                  esOtroServicio: s.esOtroServicio,
                });
                return (
                  <Link
                    key={s.id}
                    href={s.esOtroServicio ? '/servicios' : '/despacho'}
                    className={`block rounded-xl border p-3.5 transition-colors ${
                      alerta.nivel === 'danger'
                        ? 'border-[#e58d92] bg-[#fff5f5] hover:bg-[#ffebeb]'
                        : alerta.nivel === 'warning'
                          ? 'border-[#eed28a] bg-[#fffbf0] hover:bg-[#fef4d8]'
                          : s.esOtroServicio
                            ? 'border-[#c4daf8] bg-[#f5f9ff] hover:bg-[#eaf2ff]'
                            : 'border-[#dfe5ea] bg-[#fafbfc] hover:bg-[#f2f5f8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#651a21] px-2 py-0.5 font-display text-sm font-bold text-white">
                            {s.unidad_codigo}
                          </span>
                          <Badge
                            label={
                              s.esOtroServicio
                                ? 'En servicio'
                                : enEscena
                                  ? 'En escena'
                                  : 'En camino'
                            }
                            tone={s.esOtroServicio ? 'neutral' : enEscena ? 'warning' : 'danger'}
                          />
                          <span className="truncate text-xs font-bold text-[#20282f]">
                            {s.esOtroServicio
                              ? nombreTipoServicio(s.tipo_servicio)
                              : s.numero_acta
                                ? `Acta ${s.numero_acta}`
                                : `Emergencia #${s.emergencia_id}`}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-xs text-[#546470]">
                          <strong>Op.:</strong> {s.operador.nombre}
                          {s.jefe ? ` · Jefe: ${s.jefe.nombre}` : ''}
                        </p>
                        {s.detalle && (
                          <p className="mt-0.5 truncate text-[11px] text-[#697580]">{s.detalle}</p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-sm font-bold ${
                            alerta.nivel === 'danger'
                              ? 'bg-[#b8242c] text-white'
                              : alerta.nivel === 'warning'
                                ? 'bg-[#f5e3b0] text-[#7a4f06]'
                                : 'bg-[#e8f5ed] text-[#1c6b42]'
                          }`}
                        >
                          <Timer className="h-3.5 w-3.5" />
                          <span>{formatearCronometro(segs)}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-[#697580]">
                          Salida {formatearFechaHora(s.salida, '—', false).slice(-5)}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Derecha: Estado visual de cada unidad de la flota */}
        <div className="bcbm-card flex flex-col p-4 sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf7ef] text-[#1f8a52]">
                <Truck className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#20282f]">
                  Estado de flota
                </h2>
                <p className="text-xs text-[#697580]">
                  Cada unidad con su disponibilidad actual
                </p>
              </div>
            </div>
            <Link
              href="/unidades"
              className="inline-flex items-center gap-1 rounded-md bg-[#f8f9fb] px-2.5 py-1 text-xs font-bold text-[#42505b] hover:bg-[#edf1f4]"
            >
              <span>Ver dotación</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Filtros rápidos de flota */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                ['TODAS', `Todas (${flota.length})`],
                ['DISPONIBLE', `Disponibles (${conteoFlota.disp})`],
                ['FUERA', `Fuera (${conteoFlota.fuera})`],
                ['MANTENIMIENTO', `Mant. (${conteoFlota.mant})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFiltroFlota(key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  filtroFlota === key
                    ? 'bg-[#651a21] text-white'
                    : 'bg-[#f3f5f7] text-[#42505b] hover:bg-[#e5eaee]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {flotaFiltrada.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-xs text-[#697580]">
              No hay unidades en esta categoría.
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 max-h-[290px] overflow-y-auto pr-0.5">
              {flotaFiltrada.map((u) => {
                const st = ESTADO_UNIDAD_STYLE[u.estado] ?? ESTADO_UNIDAD_STYLE.DISPONIBLE;
                return (
                  <Link
                    key={u.id}
                    href="/unidades"
                    className={`rounded-xl border p-2.5 transition-colors ${st.card}`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-base font-bold text-[#20282f]">
                        {u.codigo}
                      </span>
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} />
                    </div>
                    <div className="truncate text-[11px] text-[#546470]">{u.tipo}</div>
                    <div className={`mt-1 text-[10px] font-bold uppercase tracking-wide ${st.label}`}>
                      {ESTADO_UNIDAD_LABELS[u.estado]}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5. GRÁFICOS ANALÍTICOS */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Emergencias últimos 7 días */}
        <div className="bcbm-card min-w-0 p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#20282f]">
                Emergencias en los últimos 7 días
              </h3>
              <p className="text-xs text-[#697580]">Tendencia diaria de actas registradas</p>
            </div>
            <span className="rounded-full bg-[#fff0f1] px-3 py-1 text-xs font-bold text-[#9d1b23]">
              {totalSemana} {totalSemana === 1 ? 'acta' : 'actas'} esta semana
            </span>
          </div>
          <div className="mt-4 h-56 sm:h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={semanaChart} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="bcbmAreaRed" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#b8242c" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#b8242c" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7ebee" vertical={false} />
                <XAxis
                  dataKey="dia"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#657582', fontWeight: 600 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#657582' }}
                />
                <Tooltip
                  formatter={(val: number) => [`${val} ${val === 1 ? 'acta' : 'actas'}`, 'Emergencias']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fecha ?? ''}
                  contentStyle={{
                    borderRadius: 10,
                    borderColor: '#dce2e8',
                    fontSize: 12,
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cantidad"
                  stroke="#b8242c"
                  strokeWidth={2.75}
                  fill="url(#bcbmAreaRed)"
                  dot={{ r: 4, fill: '#ffffff', stroke: '#b8242c', strokeWidth: 2.2 }}
                  activeDot={{ r: 6, fill: '#b8242c', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribución de flota */}
        <div className="bcbm-card min-w-0 p-4 sm:p-5 lg:col-span-5">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#20282f]">
              Distribución de unidades
            </h3>
            <p className="text-xs text-[#697580]">Proporción actual por estado operativo</p>
          </div>
          {flotaChart.length === 0 ? (
            <div className="flex h-56 sm:h-60 items-center justify-center text-sm text-[#697580]">
              Aún no hay unidades registradas.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-[170px_1fr]">
              <div className="relative mx-auto h-44 w-44 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={flotaChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {flotaChart.map((entry) => (
                        <Cell key={entry.estado} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => [`${val} unidades`, 'Cantidad']}
                      contentStyle={{ borderRadius: 10, borderColor: '#dce2e8', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-bold text-[#20282f]">
                    {unidadesTotal}
                  </span>
                  <span className="text-[10px] font-semibold uppercase text-[#697580]">Flota</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {flotaChart.map((u) => {
                  const pct = porcentaje(u.value, unidadesTotal);
                  return (
                    <div key={u.estado} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: u.color }}
                          />
                          <span className="truncate font-semibold text-[#34414c]">{u.name}</span>
                        </div>
                        <span className="shrink-0 font-bold text-[#20282f]">
                          {u.value}{' '}
                          <span className="font-normal text-[#697580]">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#edf1f4]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: u.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6. PULSO DE CABINA (3 COLUMNAS: EMERGENCIAS · NOVEDADES · MANTENIMIENTOS) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Emergencias recientes */}
        <div className="bcbm-card flex flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#edf0f3] pb-3">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#b8242c]" />
              <h3 className="font-display text-base font-bold text-[#20282f]">
                Emergencias recientes
              </h3>
            </div>
            <Link href="/emergencias" className="text-xs font-bold text-[#af2029] hover:underline">
              Ver todas →
            </Link>
          </div>
          <div className="mt-2 flex-1 divide-y divide-[#edf0f3]">
            {recientes.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#697580]">
                No hay emergencias registradas recientemente.
              </p>
            ) : (
              recientes.slice(0, 5).map((r) => (
                <Link
                  key={r.id}
                  href="/emergencias"
                  className="flex items-start justify-between gap-2.5 py-2.5 hover:bg-[#fafbfc] rounded-md px-1 -mx-1 transition-colors"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${colorDotPrioridad(r.prioridad, r.estado)}`}
                      title={r.prioridad ? `Prioridad ${PRIORIDAD_LABELS[r.prioridad]}` : undefined}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#20282f]">
                        {r.acta} · {r.tipo}
                      </div>
                      <div className="truncate text-[11px] text-[#546470]">
                        {r.direccion || 'Sin dirección'}
                      </div>
                      <div className="text-[10px] text-[#89949e]">
                        {formatearFechaHora(r.fecha, '—', false)}
                      </div>
                    </div>
                  </div>
                  <Badge
                    label={ESTADO_EMERGENCIA_LABELS[r.estado]}
                    tone={tonoEmergenciaDashboard(r.estado)}
                  />
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Libro de novedades reciente */}
        <div className="bcbm-card flex flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#edf0f3] pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#651a21]" />
              <h3 className="font-display text-base font-bold text-[#20282f]">
                Libro de novedades
              </h3>
            </div>
            <Link href="/novedades" className="text-xs font-bold text-[#af2029] hover:underline">
              Ver libro →
            </Link>
          </div>
          <div className="mt-2 flex-1 divide-y divide-[#edf0f3]">
            {novedades.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-[#697580]">Aún no hay anotaciones de cabina.</p>
                <Link
                  href="/novedades"
                  className="mt-2 inline-block text-xs font-bold text-[#af2029] hover:underline"
                >
                  Registrar primera novedad →
                </Link>
              </div>
            ) : (
              novedades.map((n) => (
                <Link
                  key={n.id}
                  href="/novedades"
                  className="block py-2.5 hover:bg-[#fafbfc] rounded-md px-1 -mx-1 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#f3f5f7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#42505b]">
                      {NOVEDAD_CAT_LABELS[n.categoria] ?? n.categoria}
                    </span>
                    <span className="text-[10px] text-[#89949e]">
                      {formatearFechaHora(n.fecha_hora, '—', false)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs font-medium text-[#20282f]">
                    {n.contenido}
                  </p>
                  <div className="mt-0.5 text-[10px] text-[#697580]">Por {n.autor_username}</div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Mantenimientos próximos */}
        <div className="bcbm-card flex flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#edf0f3] pb-3">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#d97706]" />
              <h3 className="font-display text-base font-bold text-[#20282f]">
                Mantenimientos próximos
              </h3>
            </div>
            <Link href="/mantenimiento" className="text-xs font-bold text-[#af2029] hover:underline">
              Ver plan →
            </Link>
          </div>
          <div className="mt-2 flex-1 divide-y divide-[#edf0f3]">
            {mantenimientos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <ShieldCheck className="h-8 w-8 text-[#1f8a52]/70" />
                <p className="mt-1.5 text-xs font-semibold text-[#34414c]">
                  Sin vencimientos en los próximos 30 días
                </p>
              </div>
            ) : (
              mantenimientos.slice(0, 5).map((m) => {
                const vencido = Boolean(m.proximaFecha && m.proximaFecha < hoyIso);
                return (
                  <Link
                    key={m.id}
                    href="/mantenimiento"
                    className="block py-2.5 hover:bg-[#fafbfc] rounded-md px-1 -mx-1 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#20282f]">{m.equipo}</span>
                      <Badge
                        label={vencido ? `Vencido · ${formatearFecha(m.proximaFecha)}` : formatearFecha(m.proximaFecha)}
                        tone={vencido ? 'danger' : 'warning'}
                      />
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#697580]">{m.descripcion}</p>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 7. CLIMA MANAGUA + HIDRANTES + ACCESOS RÁPIDOS */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ClimaCard
            clima={clima}
            climaNota={climaNota}
            cargando={cargandoClima}
            onRefresh={actualizarClima}
          />
        </div>
        <Link
          href="/mapa"
          className="bcbm-card group flex items-center justify-between gap-3 p-4 transition-colors hover:border-[#15803d] lg:col-span-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf7ef] text-[#15803d]">
              <Droplets className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#15803d]">
                RED DE HIDRANTES
              </div>
              <div className="font-display text-lg font-bold text-[#20282f]">
                {datos.hidrantesOperativos ?? 0} / {datos.hidrantesTotal ?? 0} operativos
              </div>
              <div className="truncate text-[11px] text-[#697580]">
                Ver en mapa por Distritos I–VII
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#15803d] transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* Accesos rápidos a módulos */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#25313b]">
            Accesos directos de cabina
          </h3>
          <span className="text-[11px] text-[#73808a]">
            Perfil activo: {ROL_LABELS[datos.rol]}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QuickModuleCard
            icon={ClipboardList}
            iconBg="bg-[#edf4fc] text-[#1d4ed8]"
            title="Otros servicios"
            desc="Gestiona apoyos, traslados, capacitaciones y salidas administrativas."
            href="/servicios"
            cta="Abrir servicios"
          />
          <QuickModuleCard
            icon={ClipboardCheck}
            iconBg="bg-[#eaf7ef] text-[#1c6b42]"
            title="Guardia y pase de lista"
            desc="Control de asistencia Escuadra A/B integrado con despacho."
            href="/guardia"
            cta="Gestionar guardia"
          />
          <QuickModuleCard
            icon={BarChart3}
            iconBg="bg-[#fdecee] text-[#9d1b23]"
            title="Reportes oficiales"
            desc="Vista previa, impresión y exportación PDF, Excel y CSV."
            href="/reportes"
            cta="Abrir reportes"
          />
          {datos.rol === 'ADMIN' ? (
            <QuickModuleCard
              icon={History}
              iconBg="bg-[#f3f0ff] text-[#5b21b6]"
              title="Auditoría del sistema"
              desc="Bitácora inmutable de cambios, actas y operaciones de cabina."
              href="/auditoria"
              cta="Ver auditoría"
            />
          ) : (
            <QuickModuleCard
              icon={BookOpen}
              iconBg="bg-[#fff6df] text-[#9a630a]"
              title="Novedades y relevos"
              desc="Registra entregas de turno, consignas y notas de cabina."
              href="/novedades"
              cta="Abrir libro"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ClimaCard({
  clima,
  climaNota,
  cargando,
  onRefresh,
}: {
  clima: string;
  climaNota: string;
  cargando: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="bcbm-card flex h-full flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff6df] text-[#a6791c]">
          <CloudSun className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#a6232a]">
            TIEMPO EN MANAGUA
          </div>
          <p className="text-sm font-semibold text-[#20282f]">{clima}</p>
          <p className="text-[11px] text-[#697580]">{climaNota}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={cargando}
        className="bcbm-btn bcbm-btn-secondary shrink-0 text-xs"
      >
        {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>Actualizar clima</span>
      </button>
    </div>
  );
}

function QuickModuleCard({
  icon: Icon,
  iconBg,
  title,
  desc,
  href,
  cta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  title: string;
  desc: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="bcbm-card group flex flex-col justify-between p-4 transition-all hover:border-[#bc252d] hover:shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="font-display text-sm font-bold text-[#20282f]">{title}</div>
          <p className="mt-0.5 text-xs text-[#697580]">{desc}</p>
        </div>
      </div>
      <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#af2029] group-hover:underline">
        <span>{cta}</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

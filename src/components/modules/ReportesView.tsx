'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Flame,
  Info,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  Search,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_EMERGENCIA_LABELS, normalizarBusqueda, PRIORIDAD_LABELS } from '@/lib/domain/constants';
import {
  formatearFecha,
  formatearFechaHora,
  formatearPorcentaje,
  hoyManagua,
  primerDiaMesManagua,
  sumarDias,
} from '@/lib/domain/datetime';
import {
  direccionVisible,
  prioridadVisible,
  referenciaActa,
  resultadoVisible,
  resumenCabina,
  resumenCabinaSeccion,
  resumenPersonal,
} from '@/lib/domain/report-calculations';
import type {
  EstadoEmergenciaDb,
  PrioridadEmergencia,
  ReporteCabinaFila,
  ReporteConteo,
  ReporteEmergenciasDatos,
  ReporteEquiposDatos,
  ReportePersonalFila,
} from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';

type ReportTab = 'cabina' | 'emergencias' | 'equipos' | 'personal';

function rangoMesAnterior(hoyIso: string): { desde: string; hasta: string } {
  const [y, m] = hoyIso.split('-').map(Number);
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const ultimoDia = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
  const mm = String(prevM).padStart(2, '0');
  return {
    desde: `${prevY}-${mm}-01`,
    hasta: `${prevY}-${mm}-${String(ultimoDia).padStart(2, '0')}`,
  };
}

function tonoEstadoActa(estado: EstadoEmergenciaDb): 'warning' | 'ok' | 'neutral' {
  if (estado === 'REPORTADA') return 'warning';
  if (estado === 'EN_CURSO') return 'ok';
  return 'neutral';
}

function barraColorPct(pct: number): string {
  if (pct >= 0.5) return 'bg-[#b8242c]';
  if (pct >= 0.25) return 'bg-[#d97706]';
  return 'bg-[#1d4ed8]';
}

export function ReportesView() {
  const hoy = useMemo(() => hoyManagua(), []);
  const [tab, setTab] = useState<ReportTab>('cabina');
  const [error, setError] = useState<string | null>(null);

  // Período compartido para Cabina / Emergencias / Personal
  const [desde, setDesde] = useState(() => primerDiaMesManagua());
  const [hasta, setHasta] = useState(() => hoyManagua());

  // 1. Reporte de Cabina
  const [cabinaSeccion, setCabinaSeccion] = useState<'Unidades' | 'Emergencias' | 'Personal'>('Unidades');
  const [cabinaFilas, setCabinaFilas] = useState<ReporteCabinaFila[]>([]);
  const [cabinaLoading, setCabinaLoading] = useState(false);
  const [mostrarSinSalidas, setMostrarSinSalidas] = useState(false);

  // 2. Reporte de Emergencias
  const [emTipos, setEmTipos] = useState<{ id: number; nombre: string }[]>([]);
  const [emTipoId, setEmTipoId] = useState('');
  const [emPrioridad, setEmPrioridad] = useState('');
  const [emEstado, setEmEstado] = useState('');
  const [emSubTab, setEmSubTab] = useState<'actas' | 'tipo' | 'prioridad' | 'estado' | 'resultado'>('tipo');
  const [emDatos, setEmDatos] = useState<ReporteEmergenciasDatos | null>(null);
  const [emLoading, setEmLoading] = useState(false);
  const [buscarActa, setBuscarActa] = useState('');

  // 3. Reporte de Equipos y Mantenimiento
  const [eqDesde, setEqDesde] = useState(() => hoyManagua());
  const [eqHasta, setEqHasta] = useState(() => sumarDias(hoyManagua(), 30));
  const [eqSubTab, setEqSubTab] = useState<'inventario' | 'dotacion' | 'pendientes' | 'historial'>('inventario');
  const [eqDatos, setEqDatos] = useState<ReporteEquiposDatos | null>(null);
  const [eqLoading, setEqLoading] = useState(false);
  const [buscarEquipo, setBuscarEquipo] = useState('');

  // 4. Participación del Personal
  const [perFilas, setPerFilas] = useState<ReportePersonalFila[]>([]);
  const [perLoading, setPerLoading] = useState(false);
  const [buscarPersona, setBuscarPersona] = useState('');

  // Modal de vista previa PDF embebido
  const [previewModal, setPreviewModal] = useState<{
    titulo: string;
    pdfUrl: string;
    pdfDownloadUrl: string;
    excelUrl: string;
    csvUrl?: string;
  } | null>(null);

  const cargarCabina = useCallback(async () => {
    setCabinaLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ filas: ReporteCabinaFila[] }>(
        `/api/reportes/cabina?desde=${desde}&hasta=${hasta}`,
      );
      setCabinaFilas(res.filas);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el reporte de cabina.');
    } finally {
      setCabinaLoading(false);
    }
  }, [desde, hasta]);

  const cargarEmergencias = useCallback(async () => {
    setEmLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ desde, hasta });
      if (emTipoId) qs.set('tipoId', emTipoId);
      if (emPrioridad) qs.set('prioridad', emPrioridad);
      if (emEstado) qs.set('estado', emEstado);
      const res = await apiFetch<{
        reporte: ReporteEmergenciasDatos;
        tipos: { id: number; nombre: string }[];
      }>(`/api/reportes/emergencias?${qs.toString()}`);
      setEmDatos(res.reporte);
      setEmTipos(res.tipos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el reporte de emergencias.');
    } finally {
      setEmLoading(false);
    }
  }, [desde, hasta, emTipoId, emPrioridad, emEstado]);

  const cargarEquipos = useCallback(async () => {
    setEqLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ reporte: ReporteEquiposDatos }>(
        `/api/reportes/equipos?desde=${eqDesde}&hasta=${eqHasta}`,
      );
      setEqDatos(res.reporte);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el reporte de equipos.');
    } finally {
      setEqLoading(false);
    }
  }, [eqDesde, eqHasta]);

  const cargarPersonal = useCallback(async () => {
    setPerLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ filas: ReportePersonalFila[] }>(
        `/api/reportes/personal?desde=${desde}&hasta=${hasta}`,
      );
      setPerFilas(res.filas);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar participación del personal.');
    } finally {
      setPerLoading(false);
    }
  }, [desde, hasta]);

  useEffect(() => {
    if (tab === 'cabina') void cargarCabina();
    if (tab === 'emergencias') void cargarEmergencias();
    if (tab === 'equipos') void cargarEquipos();
    if (tab === 'personal') void cargarPersonal();
  }, [tab, cargarCabina, cargarEmergencias, cargarEquipos, cargarPersonal]);

  // Derivados de Cabina
  const cabinaGlobal = useMemo(() => resumenCabina(cabinaFilas), [cabinaFilas]);
  const cabinaResumenSec = useMemo(
    () => resumenCabinaSeccion(cabinaFilas, cabinaSeccion),
    [cabinaFilas, cabinaSeccion],
  );
  const unidadesSinSalidas = useMemo(
    () =>
      Array.from(
        new Set(
          cabinaFilas
            .filter((f) => f.seccion === 'Unidades' && f.cantidad === 0)
            .map((f) => f.grupo),
        ),
      ),
    [cabinaFilas],
  );
  const cabinaVisibles = useMemo(() => {
    const base = cabinaFilas.filter((f) => f.seccion === cabinaSeccion);
    if (cabinaSeccion === 'Unidades' && !mostrarSinSalidas) {
      return base.filter((f) => f.cantidad > 0);
    }
    return base;
  }, [cabinaFilas, cabinaSeccion, mostrarSinSalidas]);

  // Derivados de Emergencias
  const actasFiltradas = useMemo(() => {
    const lista = emDatos?.actas ?? [];
    const q = normalizarBusqueda(buscarActa);
    if (!q) return lista;
    return lista.filter((a) =>
      normalizarBusqueda(
        `${referenciaActa(a)} ${a.tipo} ${a.direccion ?? ''} ${resultadoVisible(a)}`,
      ).includes(q),
    );
  }, [emDatos, buscarActa]);

  // Derivados de Equipos
  const inventarioFiltrado = useMemo(() => {
    const lista = eqDatos?.inventario ?? [];
    const q = normalizarBusqueda(buscarEquipo);
    if (!q) return lista;
    return lista.filter((i) => normalizarBusqueda(`${i.equipo} ${i.categoria} ${i.estado}`).includes(q));
  }, [eqDatos, buscarEquipo]);

  const dotacionFiltrada = useMemo(() => {
    const lista = eqDatos?.dotacion ?? [];
    const q = normalizarBusqueda(buscarEquipo);
    if (!q) return lista;
    return lista.filter((d) => normalizarBusqueda(`${d.equipo} ${d.unidad}`).includes(q));
  }, [eqDatos, buscarEquipo]);

  // Derivados de Personal
  const perResumen = useMemo(() => resumenPersonal(perFilas), [perFilas]);
  const perFiltradas = useMemo(() => {
    const q = normalizarBusqueda(buscarPersona);
    if (!q) return perFilas;
    return perFilas.filter((f) => normalizarBusqueda(`${f.persona} ${f.organizacion}`).includes(q));
  }, [perFilas, buscarPersona]);

  const cabinaExportBase = `/api/reportes/cabina/export?desde=${desde}&hasta=${hasta}`;
  const emExportQs = new URLSearchParams({ desde, hasta });
  if (emTipoId) emExportQs.set('tipoId', emTipoId);
  if (emPrioridad) emExportQs.set('prioridad', emPrioridad);
  if (emEstado) emExportQs.set('estado', emEstado);
  const emExportBase = `/api/reportes/emergencias/export?${emExportQs.toString()}`;
  const eqExportBase = `/api/reportes/equipos/export?desde=${eqDesde}&hasta=${eqHasta}`;
  const perExportBase = `/api/reportes/personal/export?desde=${desde}&hasta=${hasta}`;

  const presetsPeriodo = useMemo(() => {
    const mesAnt = rangoMesAnterior(hoy);
    return [
      { id: 'hoy', label: 'Hoy', d: hoy, h: hoy },
      { id: '7d', label: 'Últimos 7 días', d: sumarDias(hoy, -6), h: hoy },
      { id: 'mes', label: 'Mes actual', d: primerDiaMesManagua(), h: hoy },
      { id: 'mes-ant', label: 'Mes anterior', d: mesAnt.desde, h: mesAnt.hasta },
      { id: 'anio', label: 'Este año', d: `${hoy.slice(0, 4)}-01-01`, h: hoy },
    ];
  }, [hoy]);

  const tabs: {
    key: ReportTab;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'cabina', label: 'Consolidado de Cabina', sub: 'Unidades, Emergencias y Personal', icon: BarChart3 },
    { key: 'emergencias', label: 'Emergencias', sub: 'Frecuencia, prioridades y actas', icon: Flame },
    { key: 'equipos', label: 'Equipos y Mantenimiento', sub: 'Stock, dotación y vencimientos', icon: Package },
    { key: 'personal', label: 'Participación del Personal', sub: 'Salidas por bombero/a', icon: Users },
  ];

  const periodoActivoTexto =
    tab === 'equipos'
      ? `${formatearFecha(eqDesde)} al ${formatearFecha(eqHasta)}`
      : `${formatearFecha(desde)} al ${formatearFecha(hasta)}`;

  return (
    <div className="space-y-4">
      {/* Encabezado institucional */}
      <div className="rounded-2xl border border-[#e0e6ec] bg-white p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#651a21] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#f8d778]">
                Estadísticas y Reportes · BCBM
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#dce3ea] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#42505b]">
                <Calendar className="h-3 w-3 text-[#b8242c]" />
                {periodoActivoTexto}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
              Reportes de cabina
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#697580]">
              Cifras auditadas sin duplicación, vista previa inmediata e informes oficiales en PDF,
              Excel (.xlsx) y CSV.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print bcbm-btn bcbm-btn-secondary"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir vista</span>
          </button>
        </div>

        {/* Selector principal de los 4 módulos de reportes */}
        <div className="no-print grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key);
                  setError(null);
                }}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[#651a21] bg-[#651a21] text-white shadow-sm'
                    : 'border-[#dfe5ec] bg-[#f8fafc] text-[#20282f] hover:border-[#c8d2dc] hover:bg-white'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    active ? 'bg-white/15 text-[#f8d778]' : 'bg-white text-[#651a21] border border-[#e2e8ee]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{t.label}</div>
                  <div
                    className={`mt-0.5 text-[11px] leading-snug ${
                      active ? 'text-white/80' : 'text-[#697580]'
                    }`}
                  >
                    {t.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />

      {/* ======================= TAB 1: CONSOLIDADO DE CABINA ======================= */}
      {tab === 'cabina' && (
        <div className="space-y-4">
          {/* Barra de período rápido + exportaciones */}
          <div className="no-print bcbm-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
                  Período rápido:
                </span>
                {presetsPeriodo.map((p) => {
                  const active = desde === p.d && hasta === p.h;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDesde(p.d);
                        setHasta(p.h);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-[#dce2e8] bg-white text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      titulo: `Consolidado de Cabina (${formatearFecha(desde)} al ${formatearFecha(hasta)})`,
                      pdfUrl: `${cabinaExportBase}&formato=pdf&inline=1`,
                      pdfDownloadUrl: `${cabinaExportBase}&formato=pdf`,
                      excelUrl: `${cabinaExportBase}&formato=xlsx`,
                      csvUrl: `${cabinaExportBase}&formato=csv`,
                    })
                  }
                  className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${cabinaExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs py-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${cabinaExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs py-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (4 hojas)</span>
                </a>
                <a
                  href={`${cabinaExportBase}&formato=csv`}
                  title="Descarga un archivo CSV con los 3 reportes: Unidades, Emergencias y Personal"
                  className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV (3 reportes)</span>
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="rc-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="rc-desde"
                  type="date"
                  className="bcbm-input text-xs"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="rc-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="rc-hasta"
                  type="date"
                  className="bcbm-input text-xs"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={cargarCabina}
                disabled={cabinaLoading}
                className="bcbm-btn bcbm-btn-primary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${cabinaLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <span className="text-[11px] text-[#697580] pb-1.5">
                PDF, Excel y CSV incluyen siempre los tres reportes (Unidades, Emergencias y Personal).
              </span>
            </div>
          </div>

          {/* 4 KPIs globales del Consolidado */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#b8242c]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Actas registradas
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                {cabinaGlobal.actas.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">Por fecha de apertura</div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#d97706]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Salidas totales
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                {(cabinaGlobal.salidasEmergencia + cabinaGlobal.salidasOtros).toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#546470]">
                {cabinaGlobal.salidasEmergencia} emergencias · {cabinaGlobal.salidasOtros} otros servicios
              </div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#1f6b40]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Unidades movilizadas
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#1f6b40]">
                {cabinaGlobal.unidades.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">
                {unidadesSinSalidas.length} sin salidas en el período
              </div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#1d4ed8]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Personal participante
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#1d4ed8]">
                {cabinaGlobal.personas.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#546470]">
                {cabinaGlobal.participaciones.toLocaleString('es-NI')} participaciones por salida
              </div>
            </div>
          </div>

          {/* Selector visual de los 3 reportes de Cabina */}
          <div className="no-print grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                {
                  id: 'Unidades',
                  label: '1. Reporte de Unidades',
                  desc: `${cabinaGlobal.unidades} movilizadas · ${cabinaGlobal.salidasEmergencia + cabinaGlobal.salidasOtros} salidas`,
                  icon: Truck,
                },
                {
                  id: 'Emergencias',
                  label: '2. Reporte de Emergencias',
                  desc: `${cabinaGlobal.actas} actas por tipo de incidente`,
                  icon: Flame,
                },
                {
                  id: 'Personal',
                  label: '3. Reporte de Personal',
                  desc: `${cabinaGlobal.personas} personas · ${cabinaGlobal.participaciones} participaciones`,
                  icon: Users,
                },
              ] as const
            ).map(({ id, label, desc, icon: Icon }) => {
              const active = cabinaSeccion === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCabinaSeccion(id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                    active
                      ? 'border-[#b8242c] bg-[#fdf3f4] ring-1 ring-[#b8242c]/25'
                      : 'border-[#dce2e8] bg-white hover:bg-[#f8fafc]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-[#b8242c] text-white' : 'bg-[#f1f5f9] text-[#546470]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs font-extrabold ${active ? 'text-[#751b24]' : 'text-[#20282f]'}`}>
                      {label}
                    </div>
                    <div className="text-[11px] text-[#546470] truncate">{desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Destacado de la sección activa + explicación clara del cálculo */}
          <div className="bcbm-card flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-[#e3b447] p-4">
            <div className="space-y-0.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a630a]">
                Destacado en {cabinaSeccion} · {formatearFecha(desde)} al {formatearFecha(hasta)}
              </div>
              <div className="font-display text-base sm:text-lg font-bold text-[#20282f]">
                {cabinaResumenSec}
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-[#546470]">
                <Info className="h-3.5 w-3.5 shrink-0 text-[#697580]" />
                {cabinaSeccion === 'Emergencias'
                  ? 'El porcentaje representa la proporción de cada tipo sobre el total de actas del período (suma 100%).'
                  : cabinaSeccion === 'Unidades'
                    ? 'El porcentaje muestra cómo se distribuyen las salidas dentro de cada unidad.'
                    : 'El porcentaje muestra cómo se distribuyen las participaciones dentro de cada persona.'}
              </p>
            </div>
            {cabinaSeccion === 'Unidades' && unidadesSinSalidas.length > 0 && (
              <label className="no-print inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#dce2e8] bg-[#f8fafc] px-3 py-1.5 text-xs font-semibold text-[#42505b]">
                <input
                  type="checkbox"
                  checked={mostrarSinSalidas}
                  onChange={(e) => setMostrarSinSalidas(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#651a21]"
                />
                <span>Incluir {unidadesSinSalidas.length} unidades sin salidas</span>
              </label>
            )}
          </div>

          {/* Tabla de la sección activa de Cabina */}
          <div className="bcbm-card overflow-hidden">
            <div className="overflow-x-auto">
              {cabinaSeccion === 'Emergencias' ? (
                <table className="bcbm-table">
                  <thead>
                    <tr>
                      <th>Tipo de emergencia</th>
                      <th className="text-right">Actas registradas</th>
                      <th className="w-56 text-right">% del período</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cabinaLoading ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center">
                          <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                        </td>
                      </tr>
                    ) : cabinaVisibles.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center text-sm text-[#697580]">
                          No se registraron actas de emergencia en el período consultado.
                        </td>
                      </tr>
                    ) : (
                      cabinaVisibles.map((f, idx) => (
                        <tr key={`${f.grupo}-${idx}`}>
                          <td className="font-semibold text-[#20282f]">{f.grupo}</td>
                          <td className="text-right font-bold">{f.cantidad.toLocaleString('es-NI')}</td>
                          <td className="text-right">
                            <PctBar pct={f.porcentaje} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {cabinaVisibles.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
                        <td>TOTAL DEL PERÍODO ({cabinaVisibles.length} tipos)</td>
                        <td className="text-right">{cabinaGlobal.actas.toLocaleString('es-NI')}</td>
                        <td className="text-right text-[#751b24]">100.0%</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              ) : (
                <table className="bcbm-table">
                  <thead>
                    <tr>
                      <th>{cabinaSeccion === 'Unidades' ? 'Unidad' : 'Bombero / Bombera'}</th>
                      <th>Actividad realizada</th>
                      <th className="text-right">
                        {cabinaSeccion === 'Unidades' ? 'Salidas' : 'Participaciones'}
                      </th>
                      <th className="text-right">
                        {cabinaSeccion === 'Unidades' ? 'Total unidad' : 'Total persona'}
                      </th>
                      <th className="w-52 text-right">
                        {cabinaSeccion === 'Unidades' ? '% de la unidad' : '% de la persona'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {cabinaLoading ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center">
                          <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                        </td>
                      </tr>
                    ) : cabinaVisibles.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-[#697580]">
                          {cabinaSeccion === 'Unidades'
                            ? 'No se registraron salidas de unidades en el período consultado.'
                            : 'No se registraron participaciones del personal en el período consultado.'}
                        </td>
                      </tr>
                    ) : (
                      cabinaVisibles.map((f, idx) => {
                        const mismoGrupoAnterior = idx > 0 && cabinaVisibles[idx - 1].grupo === f.grupo;
                        return (
                          <tr
                            key={`${f.grupo}-${f.tipo}-${idx}`}
                            className={f.cantidad === 0 ? 'opacity-60' : ''}
                          >
                            <td className="font-bold text-[#20282f]">
                              {mismoGrupoAnterior ? (
                                <span className="text-[#94a3b8] font-normal pl-2">↳</span>
                              ) : (
                                f.grupo
                              )}
                            </td>
                            <td>
                              {f.tipo.startsWith('Emergencia · ') ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="h-2 w-2 rounded-full bg-[#b8242c]" />
                                  <span>{f.tipo}</span>
                                </span>
                              ) : f.tipo.startsWith('Servicio · ') ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="h-2 w-2 rounded-full bg-[#1d4ed8]" />
                                  <span>{f.tipo}</span>
                                </span>
                              ) : (
                                <span className="italic text-[#7a8793]">{f.tipo}</span>
                              )}
                            </td>
                            <td className="text-right font-semibold">
                              {f.cantidad.toLocaleString('es-NI')}
                            </td>
                            <td className="text-right font-bold text-[#20282f]">
                              {mismoGrupoAnterior ? '—' : f.total.toLocaleString('es-NI')}
                            </td>
                            <td className="text-right">
                              <PctBar pct={f.porcentaje} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {cabinaVisibles.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
                        <td>
                          {cabinaSeccion === 'Unidades'
                            ? `TOTAL (${cabinaGlobal.unidades} unidades movilizadas)`
                            : `TOTAL (${cabinaGlobal.personas} personas)`}
                        </td>
                        <td className="text-xs font-normal text-[#546470]">
                          Emergencias y otros servicios
                        </td>
                        <td className="text-right">
                          {cabinaVisibles.reduce((s, f) => s + f.cantidad, 0).toLocaleString('es-NI')}
                        </td>
                        <td className="text-right">
                          {cabinaVisibles.reduce((s, f) => s + f.cantidad, 0).toLocaleString('es-NI')}
                        </td>
                        <td className="text-right text-[#697580]">—</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
            </div>
          </div>

          {cabinaSeccion === 'Unidades' && !mostrarSinSalidas && unidadesSinSalidas.length > 0 && (
            <div className="rounded-xl border border-[#e3e8ee] bg-[#f8fafc] px-4 py-2.5 text-xs text-[#546470]">
              <strong>Unidades sin salidas en el período ({unidadesSinSalidas.length}):</strong>{' '}
              {unidadesSinSalidas.join(', ')}.
            </div>
          )}
        </div>
      )}

      {/* ======================= TAB 2: EMERGENCIAS ======================= */}
      {tab === 'emergencias' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
                  Período rápido:
                </span>
                {presetsPeriodo.map((p) => {
                  const active = desde === p.d && hasta === p.h;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDesde(p.d);
                        setHasta(p.h);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-[#dce2e8] bg-white text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      titulo: `Reporte de Emergencias (${formatearFecha(desde)} al ${formatearFecha(hasta)})`,
                      pdfUrl: `${emExportBase}&formato=pdf&inline=1`,
                      pdfDownloadUrl: `${emExportBase}&formato=pdf`,
                      excelUrl: `${emExportBase}&formato=xlsx`,
                    })
                  }
                  className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${emExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs py-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${emExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs py-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (6 hojas)</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 items-end">
              <div>
                <label htmlFor="re-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="re-desde"
                  type="date"
                  className="bcbm-input text-xs"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="re-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="re-hasta"
                  type="date"
                  className="bcbm-input text-xs"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="re-tipo" className="bcbm-label">
                  Tipo
                </label>
                <select
                  id="re-tipo"
                  className="bcbm-input text-xs"
                  value={emTipoId}
                  onChange={(e) => setEmTipoId(e.target.value)}
                >
                  <option value="">Todos</option>
                  {emTipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="re-prio" className="bcbm-label">
                  Prioridad
                </label>
                <select
                  id="re-prio"
                  className="bcbm-input text-xs"
                  value={emPrioridad}
                  onChange={(e) => setEmPrioridad(e.target.value)}
                >
                  <option value="">Todas</option>
                  {(['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as PrioridadEmergencia[]).map((p) => (
                    <option key={p} value={p}>
                      {PRIORIDAD_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="re-est" className="bcbm-label">
                  Estado
                </label>
                <select
                  id="re-est"
                  className="bcbm-input text-xs"
                  value={emEstado}
                  onChange={(e) => setEmEstado(e.target.value)}
                >
                  <option value="">Todos</option>
                  <option value="REPORTADA">Pendiente</option>
                  <option value="EN_CURSO">En proceso</option>
                  <option value="CERRADA">Cerrada</option>
                </select>
              </div>
              <button
                type="button"
                onClick={cargarEmergencias}
                disabled={emLoading}
                className="bcbm-btn bcbm-btn-primary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${emLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
            </div>
          </div>

          {emLoading && !emDatos ? (
            <div className="bcbm-card py-12 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#b8242c]" />
            </div>
          ) : emDatos ? (
            <>
              {/* 4 KPIs de Emergencias */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#651a21]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                    Actas del período
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                    {emDatos.total}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">
                    Corte {formatearFechaHora(emDatos.generado, '—', false)}
                  </div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#b8242c]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#9b1c24]">
                    Siguen abiertas
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#b8242c]">
                    {emDatos.abiertas}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">
                    + {emDatos.abiertasAnteriores} de fechas anteriores
                  </div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#1f6b40]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1f6b40]">
                    Cerradas
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-extrabold text-[#1f6b40]">
                      {emDatos.cerradas}
                    </span>
                    <span className="text-xs font-bold text-[#286846]">
                      ({emDatos.total > 0 ? formatearPorcentaje(emDatos.cerradas / emDatos.total) : '0.0%'})
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">Tasa de cierre del período</div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#e3b447]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#8a5d10]">
                    Tipo más frecuente
                  </div>
                  <div className="mt-1 font-display text-base font-extrabold text-[#20282f] truncate" title={emDatos.frecuencia}>
                    {emDatos.masFrecuentes.length > 0
                      ? emDatos.masFrecuentes.map((m) => m.categoria).join(', ')
                      : 'Sin actas'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">
                    {emDatos.masFrecuentes.length > 0
                      ? `${emDatos.masFrecuentes[0].actas} actas (${formatearPorcentaje(emDatos.masFrecuentes[0].porcentaje)})`
                      : 'Sin incidentes en este rango'}
                  </div>
                </div>
              </div>

              {/* Sub-pestañas + buscador cuando se ve Detalle de actas */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['tipo', 'Por tipo'],
                      ['prioridad', 'Por prioridad'],
                      ['estado', 'Por estado'],
                      ['resultado', 'Por resultado'],
                      ['actas', `Detalle de actas (${emDatos.actas.length})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setEmSubTab(k)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        emSubTab === k
                          ? 'bg-[#20282f] text-white shadow-xs'
                          : 'bg-white border border-[#dce2e8] text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {emSubTab === 'actas' && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
                    <input
                      type="search"
                      className="bcbm-input pl-8 text-xs"
                      placeholder="Filtrar acta, tipo o dirección…"
                      value={buscarActa}
                      onChange={(e) => setBuscarActa(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="bcbm-card overflow-hidden">
                <div className="overflow-x-auto">
                  {emSubTab === 'actas' ? (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>N.º de acta</th>
                          <th>Apertura</th>
                          <th>Tipo</th>
                          <th>Prioridad</th>
                          <th>Estado</th>
                          <th>Dirección</th>
                          <th>Resultado</th>
                          <th>Cierre</th>
                        </tr>
                      </thead>
                      <tbody>
                        {actasFiltradas.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-sm text-[#697580]">
                              Sin actas para los filtros seleccionados.
                            </td>
                          </tr>
                        ) : (
                          actasFiltradas.map((a) => (
                            <tr key={a.id}>
                              <td className="font-bold whitespace-nowrap">{referenciaActa(a)}</td>
                              <td className="whitespace-nowrap font-mono text-xs">
                                {formatearFechaHora(a.apertura, '—', false)}
                              </td>
                              <td className="font-medium">{a.tipo}</td>
                              <td>
                                {a.prioridad ? (
                                  <Badge label={prioridadVisible(a.prioridad)} />
                                ) : (
                                  <span className="text-xs text-[#89949e]">Sin prioridad</span>
                                )}
                              </td>
                              <td>
                                <Badge
                                  label={ESTADO_EMERGENCIA_LABELS[a.estado]}
                                  tone={tonoEstadoActa(a.estado)}
                                />
                              </td>
                              <td className="max-w-[240px] truncate" title={direccionVisible(a.direccion)}>
                                {direccionVisible(a.direccion)}
                              </td>
                              <td>{resultadoVisible(a)}</td>
                              <td className="whitespace-nowrap font-mono text-xs">
                                {a.cierre ? formatearFechaHora(a.cierre, '—', false) : '—'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <TablaConteo
                      col0={
                        emSubTab === 'tipo'
                          ? 'Tipo de emergencia'
                          : emSubTab === 'prioridad'
                            ? 'Prioridad'
                            : emSubTab === 'estado'
                              ? 'Estado'
                              : 'Resultado'
                      }
                      filas={
                        emSubTab === 'tipo'
                          ? emDatos.porTipo
                          : emSubTab === 'prioridad'
                            ? emDatos.porPrioridad
                            : emSubTab === 'estado'
                              ? emDatos.porEstado
                              : emDatos.porResultado
                      }
                      totalPeriodo={emDatos.total}
                      totalAbiertas={emDatos.abiertas}
                      totalCerradas={emDatos.cerradas}
                    />
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* ======================= TAB 3: EQUIPOS Y MANTENIMIENTO ======================= */}
      {tab === 'equipos' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
                  Horizonte de mantenimiento:
                </span>
                {[
                  { label: 'Próximos 30 días', d: hoy, h: sumarDias(hoy, 30) },
                  { label: 'Próximos 60 días', d: hoy, h: sumarDias(hoy, 60) },
                  { label: 'Mes actual', d: primerDiaMesManagua(), h: hoy },
                  { label: 'Este año', d: `${hoy.slice(0, 4)}-01-01`, h: `${hoy.slice(0, 4)}-12-31` },
                ].map((p) => {
                  const active = eqDesde === p.d && eqHasta === p.h;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setEqDesde(p.d);
                        setEqHasta(p.h);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-[#dce2e8] bg-white text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      titulo: `Equipos y Mantenimiento (${formatearFecha(eqDesde)} al ${formatearFecha(eqHasta)})`,
                      pdfUrl: `${eqExportBase}&formato=pdf&inline=1`,
                      pdfDownloadUrl: `${eqExportBase}&formato=pdf`,
                      excelUrl: `${eqExportBase}&formato=xlsx`,
                    })
                  }
                  className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${eqExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs py-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${eqExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs py-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (5 hojas)</span>
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="req-desde" className="bcbm-label">
                  Mantenimiento desde
                </label>
                <input
                  id="req-desde"
                  type="date"
                  className="bcbm-input text-xs"
                  value={eqDesde}
                  onChange={(e) => setEqDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="req-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="req-hasta"
                  type="date"
                  className="bcbm-input text-xs"
                  value={eqHasta}
                  onChange={(e) => setEqHasta(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={cargarEquipos}
                disabled={eqLoading}
                className="bcbm-btn bcbm-btn-primary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${eqLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <span className="text-[11px] text-[#697580] pb-1.5">
                El plan incluye automáticamente revisiones vencidas de fechas anteriores.
              </span>
            </div>
          </div>

          {eqLoading && !eqDatos ? (
            <div className="bcbm-card py-12 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#b8242c]" />
            </div>
          ) : eqDatos ? (
            <>
              {/* 5 KPIs de Equipos y Mantenimiento */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#334155]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                    Piezas totales
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                    {eqDatos.totalPiezas.toLocaleString('es-NI')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">{eqDatos.inventario.length} tipos de equipo</div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#1d4ed8]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1d4ed8]">
                    Asignadas a flota
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#1d4ed8]">
                    {eqDatos.asignadoPiezas.toLocaleString('es-NI')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">{eqDatos.dotacion.length} asignaciones</div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#1f6b40]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1f6b40]">
                    Disponibles
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#1f6b40]">
                    {eqDatos.disponiblePiezas.toLocaleString('es-NI')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">Operativas sin asignar</div>
                </div>
                <div className="bcbm-card p-3.5 border-l-4 border-l-[#d97706]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#8a5d10]">
                    Reparación / Baja
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#9a630a]">
                    {eqDatos.reparacionPiezas} / {eqDatos.bajaPiezas}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">Fuera de disponibilidad</div>
                </div>
                <div
                  className={`bcbm-card p-3.5 border-l-4 ${
                    eqDatos.vencidosCount > 0 ? 'border-l-[#b8242c] bg-[#fff8f8]' : 'border-l-[#1f6b40]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                    <span>Rev. vencidas</span>
                    {eqDatos.vencidosCount > 0 ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-[#b8242c]" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1f6b40]" />
                    )}
                  </div>
                  <div
                    className={`mt-1 font-display text-2xl font-extrabold ${
                      eqDatos.vencidosCount > 0 ? 'text-[#b8242c]' : 'text-[#1f6b40]'
                    }`}
                  >
                    {eqDatos.vencidosCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#697580]">
                    De {eqDatos.pendientes.length} pendientes
                  </div>
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['inventario', `Inventario (${eqDatos.inventario.length})`],
                      ['dotacion', `Dotación por unidad (${eqDatos.dotacion.length})`],
                      ['pendientes', `Plan y vencidos (${eqDatos.pendientes.length})`],
                      ['historial', `Historial del período (${eqDatos.historial.length})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setEqSubTab(k)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        eqSubTab === k
                          ? 'bg-[#20282f] text-white shadow-xs'
                          : 'bg-white border border-[#dce2e8] text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {(eqSubTab === 'inventario' || eqSubTab === 'dotacion') && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
                    <input
                      type="search"
                      className="bcbm-input pl-8 text-xs"
                      placeholder="Buscar equipo, categoría o unidad…"
                      value={buscarEquipo}
                      onChange={(e) => setBuscarEquipo(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="bcbm-card overflow-hidden">
                <div className="overflow-x-auto">
                  {eqSubTab === 'inventario' && (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>Equipo</th>
                          <th>Categoría</th>
                          <th>Estado</th>
                          <th className="text-right">Total</th>
                          <th className="text-right">Asignadas</th>
                          <th className="text-right">Disponibles</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inventarioFiltrado.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-[#697580]">
                              Sin equipos registrados para este criterio.
                            </td>
                          </tr>
                        ) : (
                          inventarioFiltrado.map((i) => (
                            <tr key={i.id}>
                              <td className="font-semibold text-[#20282f]">{i.equipo}</td>
                              <td>{i.categoria}</td>
                              <td>
                                <Badge label={i.estado} />
                              </td>
                              <td className="text-right font-bold">{i.total}</td>
                              <td className="text-right">{i.asignado}</td>
                              <td className="text-right font-bold text-[#1f6b40]">{i.disponible}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {inventarioFiltrado.length > 0 && (
                        <tfoot>
                          <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
                            <td colSpan={3}>TOTAL ({inventarioFiltrado.length} equipos)</td>
                            <td className="text-right">
                              {inventarioFiltrado.reduce((s, i) => s + Number(i.total), 0)}
                            </td>
                            <td className="text-right">
                              {inventarioFiltrado.reduce((s, i) => s + Number(i.asignado), 0)}
                            </td>
                            <td className="text-right text-[#1f6b40]">
                              {inventarioFiltrado.reduce((s, i) => s + Number(i.disponible), 0)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  )}

                  {eqSubTab === 'dotacion' && (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>Unidad</th>
                          <th>Equipo a bordo</th>
                          <th className="text-right">Piezas asignadas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dotacionFiltrada.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-10 text-center text-sm text-[#697580]">
                              Sin recursos asignados a unidades.
                            </td>
                          </tr>
                        ) : (
                          dotacionFiltrada.map((d, idx) => (
                            <tr key={`${d.unidad}-${d.equipo}-${idx}`}>
                              <td className="font-bold text-[#651a21]">{d.unidad}</td>
                              <td className="font-semibold text-[#20282f]">{d.equipo}</td>
                              <td className="text-right font-bold">{d.cantidad}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {dotacionFiltrada.length > 0 && (
                        <tfoot>
                          <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
                            <td colSpan={2}>TOTAL DOTACIÓN ({dotacionFiltrada.length} asignaciones)</td>
                            <td className="text-right">
                              {dotacionFiltrada.reduce((s, d) => s + Number(d.cantidad), 0)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  )}

                  {eqSubTab === 'pendientes' && (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>Equipo</th>
                          <th>Última revisión</th>
                          <th>Próxima revisión</th>
                          <th>Situación</th>
                          <th>Descripción</th>
                          <th>Registró</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eqDatos.pendientes.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-[#697580]">
                              <Wrench className="mx-auto mb-2 h-5 w-5 text-[#1f6b40]" />
                              Sin revisiones pendientes ni vencidas para esta consulta.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.pendientes.map((p, idx) => (
                            <tr key={`${p.equipo}-${idx}`}>
                              <td className="font-semibold text-[#20282f]">{p.equipo}</td>
                              <td className="whitespace-nowrap font-mono text-xs">{formatearFecha(p.fecha)}</td>
                              <td className="whitespace-nowrap font-mono text-xs font-bold">
                                {formatearFecha(p.proxima)}
                              </td>
                              <td>
                                <Badge label={p.situacion} />
                              </td>
                              <td className="max-w-[300px]">{p.descripcion}</td>
                              <td className="text-xs text-[#546470]">{p.responsable}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {eqSubTab === 'historial' && (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>Equipo</th>
                          <th>Fecha</th>
                          <th>Próxima revisión</th>
                          <th>Descripción</th>
                          <th>Registró</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eqDatos.historial.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-sm text-[#697580]">
                              Sin revisiones registradas en el período.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.historial.map((h, idx) => (
                            <tr key={`${h.equipo}-${h.fecha}-${idx}`}>
                              <td className="font-semibold text-[#20282f]">{h.equipo}</td>
                              <td className="whitespace-nowrap font-mono text-xs">{formatearFecha(h.fecha)}</td>
                              <td className="whitespace-nowrap font-mono text-xs">{formatearFecha(h.proxima)}</td>
                              <td className="max-w-[340px]">{h.descripcion}</td>
                              <td className="text-xs text-[#546470]">{h.responsable}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* ======================= TAB 4: PARTICIPACIÓN DEL PERSONAL ======================= */}
      {tab === 'personal' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f3] pb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#697580] mr-1">
                  Período rápido:
                </span>
                {presetsPeriodo.map((p) => {
                  const active = desde === p.d && hasta === p.h;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDesde(p.d);
                        setHasta(p.h);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#651a21] bg-[#651a21] text-white'
                          : 'border-[#dce2e8] bg-white text-[#42505b] hover:bg-[#edf1f4]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      titulo: `Participación del Personal (${formatearFecha(desde)} al ${formatearFecha(hasta)})`,
                      pdfUrl: `${perExportBase}&formato=pdf&inline=1`,
                      pdfDownloadUrl: `${perExportBase}&formato=pdf`,
                      excelUrl: `${perExportBase}&formato=xlsx`,
                    })
                  }
                  className="bcbm-btn bcbm-btn-secondary text-xs py-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${perExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs py-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${perExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs py-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel</span>
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="rp-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="rp-desde"
                  type="date"
                  className="bcbm-input text-xs"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="rp-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="rp-hasta"
                  type="date"
                  className="bcbm-input text-xs"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={cargarPersonal}
                disabled={perLoading}
                className="bcbm-btn bcbm-btn-primary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${perLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <div className="relative w-full sm:w-64 sm:ml-auto">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#89949e]" />
                <input
                  type="search"
                  className="bcbm-input pl-8 text-xs"
                  placeholder="Filtrar nombre, compañía o escuadra…"
                  value={buscarPersona}
                  onChange={(e) => setBuscarPersona(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* 4 KPIs de Personal */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#651a21]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Personal participante
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                {perResumen.personas.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">Personas distintas</div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#334155]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#697580]">
                Participaciones totales
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#20282f]">
                {perResumen.participaciones.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">Sin duplicar por salida</div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#b8242c]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9b1c24]">
                En emergencias
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#b8242c]">
                {perResumen.emergencias.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">Salidas operativas</div>
            </div>
            <div className="bcbm-card p-3.5 border-l-4 border-l-[#1d4ed8]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1d4ed8]">
                En otros servicios
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#1d4ed8]">
                {perResumen.otrosServicios.toLocaleString('es-NI')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#697580]">Coberturas y gestiones</div>
            </div>
          </div>

          <div className="bcbm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th className="w-10 text-center">#</th>
                    <th>Bombero / Bombera</th>
                    <th>Compañía y escuadra</th>
                    <th className="text-right">Emergencias</th>
                    <th className="text-right">Otros servicios</th>
                    <th className="text-right">Participaciones</th>
                    <th className="w-48 text-right">% del total</th>
                  </tr>
                </thead>
                <tbody>
                  {perLoading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                      </td>
                    </tr>
                  ) : perFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#697580]">
                        Sin participaciones registradas para este período o búsqueda.
                      </td>
                    </tr>
                  ) : (
                    perFiltradas.map((f, idx) => (
                      <tr key={`${f.persona}-${idx}`}>
                        <td className="text-center font-mono text-xs font-bold text-[#7a8793]">
                          {idx + 1}
                        </td>
                        <td className="font-semibold text-[#20282f]">{f.persona}</td>
                        <td className="text-xs text-[#546470]">{f.organizacion}</td>
                        <td className="text-right">{f.emergencias.toLocaleString('es-NI')}</td>
                        <td className="text-right">{f.otros_servicios.toLocaleString('es-NI')}</td>
                        <td className="text-right font-bold text-[#20282f]">
                          {f.participaciones.toLocaleString('es-NI')}
                        </td>
                        <td className="text-right">
                          <PctBar pct={f.porcentaje} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {perFiltradas.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
                      <td />
                      <td colSpan={2}>TOTAL ({perFiltradas.length} personas mostradas)</td>
                      <td className="text-right">
                        {perFiltradas.reduce((s, f) => s + f.emergencias, 0).toLocaleString('es-NI')}
                      </td>
                      <td className="text-right">
                        {perFiltradas.reduce((s, f) => s + f.otros_servicios, 0).toLocaleString('es-NI')}
                      </td>
                      <td className="text-right">
                        {perFiltradas.reduce((s, f) => s + f.participaciones, 0).toLocaleString('es-NI')}
                      </td>
                      <td className="text-right text-[#751b24]">
                        {formatearPorcentaje(perFiltradas.reduce((s, f) => s + f.porcentaje, 0))}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal de vista previa PDF + botones de descarga */}
      <Modal
        open={Boolean(previewModal)}
        onClose={() => setPreviewModal(null)}
        title={previewModal ? `Vista previa · ${previewModal.titulo}` : 'Vista previa'}
        maxWidthClass="max-w-5xl"
        footer={
          previewModal && (
            <>
              <a href={previewModal.pdfDownloadUrl} className="bcbm-btn bcbm-btn-primary">
                <FileText className="h-4 w-4" />
                <span>Guardar PDF</span>
              </a>
              <a href={previewModal.excelUrl} className="bcbm-btn bcbm-btn-secondary">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Guardar Excel (.xlsx)</span>
              </a>
              {previewModal.csvUrl && (
                <a href={previewModal.csvUrl} className="bcbm-btn bcbm-btn-secondary">
                  <Download className="h-4 w-4" />
                  <span>Guardar CSV</span>
                </a>
              )}
              <button
                type="button"
                className="bcbm-btn bcbm-btn-secondary"
                onClick={() => setPreviewModal(null)}
              >
                Cerrar
              </button>
            </>
          )
        }
      >
        {previewModal && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dce5ef] bg-[#f4f8fc] px-3 py-2 text-xs text-[#34414c]">
              <span>
                En teléfonos y tablets puedes abrir el PDF en una pestaña nueva para desplazarte con
                comodidad por todas las páginas.
              </span>
              <a
                href={previewModal.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bcbm-btn bcbm-btn-secondary py-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir en nueva pestaña</span>
              </a>
            </div>
            <div className="h-[60dvh] sm:h-[70dvh] w-full overflow-hidden rounded-lg border border-[#dce2e8] bg-[#f5f7f9]">
              <iframe
                title={previewModal.titulo}
                src={previewModal.pdfUrl}
                className="h-full w-full"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function PctBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct * 100)));
  return (
    <div className="inline-flex items-center justify-end gap-2 w-full">
      <div className="hidden sm:block h-2 w-20 overflow-hidden rounded-full bg-[#e6ebf0]">
        <div
          className={`h-full rounded-full transition-all ${barraColorPct(pct)}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="font-mono text-xs font-bold text-[#751b24] min-w-[44px] text-right">
        {formatearPorcentaje(pct)}
      </span>
    </div>
  );
}

function TablaConteo({
  col0,
  filas,
  totalPeriodo,
  totalAbiertas,
  totalCerradas,
}: {
  col0: string;
  filas: ReporteConteo[];
  totalPeriodo: number;
  totalAbiertas: number;
  totalCerradas: number;
}) {
  return (
    <table className="bcbm-table">
      <thead>
        <tr>
          <th>{col0}</th>
          <th className="text-right">Actas</th>
          <th className="w-52 text-right">% del período</th>
          <th className="text-right">Siguen abiertas</th>
          <th className="text-right">Cerradas</th>
        </tr>
      </thead>
      <tbody>
        {filas.length === 0 ? (
          <tr>
            <td colSpan={5} className="py-10 text-center text-sm text-[#697580]">
              Sin registros en este período.
            </td>
          </tr>
        ) : (
          filas.map((c) => (
            <tr key={c.categoria}>
              <td className="font-semibold text-[#20282f]">{c.categoria}</td>
              <td className="text-right font-bold">{c.actas}</td>
              <td className="text-right">
                <PctBar pct={c.porcentaje} />
              </td>
              <td className="text-right">{c.abiertas}</td>
              <td className="text-right">{c.cerradas}</td>
            </tr>
          ))
        )}
      </tbody>
      {filas.length > 0 && totalPeriodo > 0 && (
        <tfoot>
          <tr className="bg-[#f1f4f8] font-bold text-[#20282f]">
            <td>TOTAL DEL PERÍODO</td>
            <td className="text-right">{totalPeriodo}</td>
            <td className="text-right text-[#751b24]">100.0%</td>
            <td className="text-right">{totalAbiertas}</td>
            <td className="text-right">{totalCerradas}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

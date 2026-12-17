'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Flame,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_EMERGENCIA_LABELS, PRIORIDAD_LABELS } from '@/lib/domain/constants';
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

export function ReportesView() {
  const [tab, setTab] = useState<ReportTab>('cabina');
  const [error, setError] = useState<string | null>(null);

  // Período compartido para Cabina / Emergencias / Personal
  const [desde, setDesde] = useState(() => primerDiaMesManagua());
  const [hasta, setHasta] = useState(() => hoyManagua());

  // 1. Reporte de Cabina
  const [cabinaSeccion, setCabinaSeccion] = useState<'Unidades' | 'Emergencias' | 'Personal'>('Unidades');
  const [cabinaFilas, setCabinaFilas] = useState<ReporteCabinaFila[]>([]);
  const [cabinaLoading, setCabinaLoading] = useState(false);

  // 2. Reporte de Emergencias
  const [emTipos, setEmTipos] = useState<{ id: number; nombre: string }[]>([]);
  const [emTipoId, setEmTipoId] = useState('');
  const [emPrioridad, setEmPrioridad] = useState('');
  const [emEstado, setEmEstado] = useState('');
  const [emSubTab, setEmSubTab] = useState<'actas' | 'tipo' | 'prioridad' | 'estado' | 'resultado'>('actas');
  const [emDatos, setEmDatos] = useState<ReporteEmergenciasDatos | null>(null);
  const [emLoading, setEmLoading] = useState(false);

  // 3. Reporte de Equipos y Mantenimiento
  const [eqDesde, setEqDesde] = useState(() => hoyManagua());
  const [eqHasta, setEqHasta] = useState(() => sumarDias(hoyManagua(), 30));
  const [eqSubTab, setEqSubTab] = useState<'inventario' | 'dotacion' | 'pendientes' | 'historial'>('inventario');
  const [eqDatos, setEqDatos] = useState<ReporteEquiposDatos | null>(null);
  const [eqLoading, setEqLoading] = useState(false);

  // 4. Participación del Personal
  const [perFilas, setPerFilas] = useState<ReportePersonalFila[]>([]);
  const [perLoading, setPerLoading] = useState(false);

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

  const cabinaVisibles = useMemo(
    () => cabinaFilas.filter((f) => f.seccion === cabinaSeccion),
    [cabinaFilas, cabinaSeccion],
  );
  const cabinaGlobal = useMemo(() => resumenCabina(cabinaFilas), [cabinaFilas]);
  const cabinaResumenSec = useMemo(
    () => resumenCabinaSeccion(cabinaFilas, cabinaSeccion),
    [cabinaFilas, cabinaSeccion],
  );
  const perResumen = useMemo(() => resumenPersonal(perFilas), [perFilas]);

  const cabinaExportBase = `/api/reportes/cabina/export?desde=${desde}&hasta=${hasta}`;
  const emExportQs = new URLSearchParams({ desde, hasta });
  if (emTipoId) emExportQs.set('tipoId', emTipoId);
  if (emPrioridad) emExportQs.set('prioridad', emPrioridad);
  if (emEstado) emExportQs.set('estado', emEstado);
  const emExportBase = `/api/reportes/emergencias/export?${emExportQs.toString()}`;
  const eqExportBase = `/api/reportes/equipos/export?desde=${eqDesde}&hasta=${eqHasta}`;
  const perExportBase = `/api/reportes/personal/export?desde=${desde}&hasta=${hasta}`;

  const tabs: { key: ReportTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'cabina', label: 'Cabina (Unidades / Emergencias / Personal)', icon: BarChart3 },
    { key: 'emergencias', label: 'Emergencias', icon: Flame },
    { key: 'equipos', label: 'Equipos y mantenimiento', icon: Package },
    { key: 'personal', label: 'Participación del personal', icon: Users },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">PUESTO DE MANDO</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Reportes de cabina
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Estadísticas sin duplicación, vista previa, impresión y exportaciones oficiales en PDF y
            Excel (.xlsx).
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

      {/* Selector de reporte */}
      <div className="no-print flex flex-wrap gap-1.5 border-b border-[#e0e5e9] pb-2">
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
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#751b24] text-white shadow-sm'
                  : 'bg-white text-[#42505b] border border-[#dce2e8] hover:bg-[#edf1f4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />

      {/* ======================= TAB 1: CABINA ======================= */}
      {tab === 'cabina' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="rc-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="rc-desde"
                  type="date"
                  className="bcbm-input"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="rc-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="rc-hasta"
                  type="date"
                  className="bcbm-input"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-44">
                <label htmlFor="rc-sec" className="bcbm-label">
                  Reporte visible
                </label>
                <select
                  id="rc-sec"
                  className="bcbm-input"
                  value={cabinaSeccion}
                  onChange={(e) =>
                    setCabinaSeccion(e.target.value as 'Unidades' | 'Emergencias' | 'Personal')
                  }
                >
                  <option value="Unidades">Unidades</option>
                  <option value="Emergencias">Emergencias</option>
                  <option value="Personal">Personal</option>
                </select>
              </div>
              <button
                type="button"
                onClick={cargarCabina}
                disabled={cabinaLoading}
                className="bcbm-btn bcbm-btn-primary w-full sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${cabinaLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <div className="flex w-full sm:w-auto sm:ml-auto flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      titulo: `Reporte de Cabina (${formatearFecha(desde)} al ${formatearFecha(hasta)})`,
                      pdfUrl: `${cabinaExportBase}&formato=pdf&inline=1`,
                      pdfDownloadUrl: `${cabinaExportBase}&formato=pdf`,
                      excelUrl: `${cabinaExportBase}&formato=xlsx`,
                      csvUrl: `${cabinaExportBase}&formato=csv`,
                    })
                  }
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${cabinaExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${cabinaExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (4 hojas)</span>
                </a>
                <a href={`${cabinaExportBase}&formato=csv`} className="bcbm-btn bcbm-btn-secondary text-xs">
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV (3 reportes)</span>
                </a>
              </div>
            </div>
          </div>

          <div className="bcbm-card border-l-4 border-l-[#e3b447] p-4 space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#a6232a]">
              Período consultado: {formatearFecha(desde)} al {formatearFecha(hasta)} · Sección:{' '}
              {cabinaSeccion}
            </div>
            <div className="font-display text-lg font-bold text-[#20282f]">{cabinaResumenSec}</div>
            <p className="text-xs text-[#546470]">{cabinaGlobal.textoGlobal}</p>
          </div>

          <div className="bcbm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>
                      {cabinaSeccion === 'Unidades'
                        ? 'Unidad'
                        : cabinaSeccion === 'Emergencias'
                          ? 'Tipo de emergencia'
                          : 'Persona'}
                    </th>
                    <th>Tipo de actividad</th>
                    <th className="text-right">
                      {cabinaSeccion === 'Unidades'
                        ? 'Salidas del tipo'
                        : cabinaSeccion === 'Emergencias'
                          ? 'Actas del tipo'
                          : 'Participaciones'}
                    </th>
                    <th className="text-right">
                      {cabinaSeccion === 'Unidades'
                        ? 'Total de la unidad'
                        : cabinaSeccion === 'Emergencias'
                          ? 'Actas del período'
                          : 'Total de la persona'}
                    </th>
                    <th className="text-right">
                      {cabinaSeccion === 'Unidades'
                        ? '% de salidas'
                        : cabinaSeccion === 'Emergencias'
                          ? '% de actas'
                          : '% de participaciones'}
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
                        No se registraron movimientos en este período para {cabinaSeccion}.
                      </td>
                    </tr>
                  ) : (
                    cabinaVisibles.map((f, idx) => (
                      <tr key={`${f.grupo}-${f.tipo}-${idx}`}>
                        <td className="font-semibold">{f.grupo}</td>
                        <td>{f.tipo}</td>
                        <td className="text-right">{f.cantidad.toLocaleString('es-NI')}</td>
                        <td className="text-right font-bold text-[#20282f]">
                          {f.total.toLocaleString('es-NI')}
                        </td>
                        <td className="text-right font-semibold text-[#751b24]">
                          {formatearPorcentaje(f.porcentaje)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-[11px] text-[#73808a]">
            Las exportaciones PDF, Excel (RESUMEN, UNIDADES, EMERGENCIAS, PERSONAL) y CSV incluyen
            siempre los tres reportes del período consultado.
          </p>
        </div>
      )}

      {/* ======================= TAB 2: EMERGENCIAS ======================= */}
      {tab === 'emergencias' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="re-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="re-desde"
                  type="date"
                  className="bcbm-input"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="re-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="re-hasta"
                  type="date"
                  className="bcbm-input"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-44">
                <label htmlFor="re-tipo" className="bcbm-label">
                  Tipo
                </label>
                <select
                  id="re-tipo"
                  className="bcbm-input"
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
              <div className="w-[calc(50%-6px)] sm:w-32">
                <label htmlFor="re-prio" className="bcbm-label">
                  Prioridad
                </label>
                <select
                  id="re-prio"
                  className="bcbm-input"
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
              <div className="w-[calc(50%-6px)] sm:w-36">
                <label htmlFor="re-est" className="bcbm-label">
                  Estado
                </label>
                <select
                  id="re-est"
                  className="bcbm-input"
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
                className="bcbm-btn bcbm-btn-primary w-full sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${emLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <div className="flex w-full sm:w-auto sm:ml-auto flex-wrap gap-2">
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
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${emExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${emExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (6 hojas)</span>
                </a>
              </div>
            </div>
          </div>

          {emDatos && (
            <>
              <div className="bcbm-card border-l-4 border-l-[#b8242c] p-4 space-y-1">
                <div className="font-display text-lg font-bold text-[#20282f]">{emDatos.resumen}</div>
                <p className="text-xs font-medium text-[#34414c]">{emDatos.frecuencia}</p>
                <p className="text-xs text-[#697580]">{emDatos.pendientesTexto}</p>
                <p className="text-[11px] text-[#73808a]">
                  Corte consultado el {formatearFechaHora(emDatos.generado, '—', false)}
                </p>
              </div>

              <div className="no-print flex flex-wrap gap-1.5">
                {(
                  [
                    ['actas', `Actas (${emDatos.actas.length})`],
                    ['tipo', 'Por tipo'],
                    ['prioridad', 'Por prioridad'],
                    ['estado', 'Por estado'],
                    ['resultado', 'Por resultado'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEmSubTab(k)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      emSubTab === k
                        ? 'bg-[#20282f] text-white'
                        : 'bg-white border border-[#dce2e8] text-[#42505b]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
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
                        {emDatos.actas.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-sm text-[#697580]">
                              Sin actas para los filtros seleccionados.
                            </td>
                          </tr>
                        ) : (
                          emDatos.actas.map((a) => (
                            <tr key={a.id}>
                              <td className="font-bold whitespace-nowrap">{referenciaActa(a)}</td>
                              <td className="whitespace-nowrap">{formatearFechaHora(a.apertura, '—', false)}</td>
                              <td>{a.tipo}</td>
                              <td>{prioridadVisible(a.prioridad)}</td>
                              <td>
                                <Badge label={ESTADO_EMERGENCIA_LABELS[a.estado]} />
                              </td>
                              <td className="max-w-[240px] truncate">{direccionVisible(a.direccion)}</td>
                              <td>{resultadoVisible(a)}</td>
                              <td className="whitespace-nowrap">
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
                    />
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ======================= TAB 3: EQUIPOS Y MANTENIMIENTO ======================= */}
      {tab === 'equipos' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="req-desde" className="bcbm-label">
                  Mantenimiento desde
                </label>
                <input
                  id="req-desde"
                  type="date"
                  className="bcbm-input"
                  value={eqDesde}
                  onChange={(e) => setEqDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="req-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="req-hasta"
                  type="date"
                  className="bcbm-input"
                  value={eqHasta}
                  onChange={(e) => setEqHasta(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={cargarEquipos}
                disabled={eqLoading}
                className="bcbm-btn bcbm-btn-primary w-full sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${eqLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <div className="flex w-full sm:w-auto sm:ml-auto flex-wrap gap-2">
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
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${eqExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${eqExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel (5 hojas)</span>
                </a>
              </div>
            </div>
          </div>

          {eqDatos && (
            <>
              <div className="bcbm-card border-l-4 border-l-[#e3b447] p-4 space-y-1">
                <div className="font-display text-lg font-bold text-[#20282f]">{eqDatos.resumen}</div>
                <p className="text-xs font-medium text-[#34414c]">{eqDatos.planTexto}</p>
                <p className="text-[11px] text-[#73808a]">
                  Inventario consultado el {formatearFechaHora(eqDatos.generado, '—', true)} · El plan
                  incluye vencidos anteriores usando la última programación por equipo.
                </p>
              </div>

              <div className="no-print flex flex-wrap gap-1.5">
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
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      eqSubTab === k
                        ? 'bg-[#20282f] text-white'
                        : 'bg-white border border-[#dce2e8] text-[#42505b]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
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
                        {eqDatos.inventario.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-sm text-[#697580]">
                              Sin equipos registrados.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.inventario.map((i) => (
                            <tr key={i.id}>
                              <td className="font-semibold">{i.equipo}</td>
                              <td>{i.categoria}</td>
                              <td>
                                <Badge label={i.estado} />
                              </td>
                              <td className="text-right font-bold">{i.total}</td>
                              <td className="text-right">{i.asignado}</td>
                              <td className="text-right font-semibold text-[#286846]">
                                {i.disponible}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {eqSubTab === 'dotacion' && (
                    <table className="bcbm-table">
                      <thead>
                        <tr>
                          <th>Equipo</th>
                          <th>Unidad</th>
                          <th className="text-right">Piezas asignadas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eqDatos.dotacion.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-8 text-center text-sm text-[#697580]">
                              Sin recursos asignados a unidades.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.dotacion.map((d, idx) => (
                            <tr key={`${d.unidad}-${d.equipo}-${idx}`}>
                              <td className="font-semibold">{d.equipo}</td>
                              <td className="font-bold">{d.unidad}</td>
                              <td className="text-right font-bold">{d.cantidad}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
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
                        </tr>
                      </thead>
                      <tbody>
                        {eqDatos.pendientes.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-sm text-[#697580]">
                              Sin revisiones pendientes para esta consulta.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.pendientes.map((p, idx) => (
                            <tr key={`${p.equipo}-${idx}`}>
                              <td className="font-semibold">{p.equipo}</td>
                              <td className="whitespace-nowrap">{formatearFecha(p.fecha)}</td>
                              <td className="whitespace-nowrap font-semibold">
                                {formatearFecha(p.proxima)}
                              </td>
                              <td>
                                <Badge label={p.situacion} />
                              </td>
                              <td className="max-w-[340px]">{p.descripcion}</td>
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
                            <td colSpan={5} className="py-8 text-center text-sm text-[#697580]">
                              Sin revisiones registradas en el período.
                            </td>
                          </tr>
                        ) : (
                          eqDatos.historial.map((h, idx) => (
                            <tr key={`${h.equipo}-${h.fecha}-${idx}`}>
                              <td className="font-semibold">{h.equipo}</td>
                              <td className="whitespace-nowrap">{formatearFecha(h.fecha)}</td>
                              <td className="whitespace-nowrap">{formatearFecha(h.proxima)}</td>
                              <td className="max-w-[340px]">{h.descripcion}</td>
                              <td>{h.responsable}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ======================= TAB 4: PARTICIPACIÓN DEL PERSONAL ======================= */}
      {tab === 'personal' && (
        <div className="space-y-4">
          <div className="no-print bcbm-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="rp-desde" className="bcbm-label">
                  Desde
                </label>
                <input
                  id="rp-desde"
                  type="date"
                  className="bcbm-input"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </div>
              <div className="w-[calc(50%-6px)] sm:w-auto">
                <label htmlFor="rp-hasta" className="bcbm-label">
                  Hasta
                </label>
                <input
                  id="rp-hasta"
                  type="date"
                  className="bcbm-input"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={cargarPersonal}
                disabled={perLoading}
                className="bcbm-btn bcbm-btn-primary w-full sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${perLoading ? 'animate-spin' : ''}`} />
                <span>Consultar</span>
              </button>
              <div className="flex w-full sm:w-auto sm:ml-auto flex-wrap gap-2">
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
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa PDF</span>
                </button>
                <a href={`${perExportBase}&formato=pdf`} className="bcbm-btn bcbm-btn-secondary text-xs">
                  <FileText className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
                <a href={`${perExportBase}&formato=xlsx`} className="bcbm-btn bcbm-btn-primary text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel</span>
                </a>
              </div>
            </div>
          </div>

          <div className="bcbm-card border-l-4 border-l-[#b8242c] p-4">
            <div className="font-display text-lg font-bold text-[#20282f]">{perResumen.texto}</div>
            <p className="text-xs text-[#697580]">
              Las participaciones cuentan una persona una sola vez por cada salida registrada en el
              período.
            </p>
          </div>

          <div className="bcbm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>Bombero o bombera</th>
                    <th>Compañía y escuadra</th>
                    <th className="text-right">Emergencias</th>
                    <th className="text-right">Otros servicios</th>
                    <th className="text-right">Participaciones</th>
                    <th className="text-right">% del total</th>
                  </tr>
                </thead>
                <tbody>
                  {perLoading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                      </td>
                    </tr>
                  ) : perFilas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-[#697580]">
                        Sin participaciones registradas en el período seleccionado.
                      </td>
                    </tr>
                  ) : (
                    perFilas.map((f, idx) => (
                      <tr key={`${f.persona}-${idx}`}>
                        <td className="font-semibold">{f.persona}</td>
                        <td>{f.organizacion}</td>
                        <td className="text-right">{f.emergencias.toLocaleString('es-NI')}</td>
                        <td className="text-right">{f.otros_servicios.toLocaleString('es-NI')}</td>
                        <td className="text-right font-bold">{f.participaciones.toLocaleString('es-NI')}</td>
                        <td className="text-right font-semibold text-[#751b24]">
                          {formatearPorcentaje(f.porcentaje)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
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
                En teléfonos y iPad puedes abrir el documento en pantalla completa para desplazar todas
                las páginas cómodamente.
              </span>
              <a
                href={previewModal.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bcbm-btn bcbm-btn-secondary py-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir PDF en nueva pestaña</span>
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

function TablaConteo({ col0, filas }: { col0: string; filas: ReporteConteo[] }) {
  return (
    <table className="bcbm-table">
      <thead>
        <tr>
          <th>{col0}</th>
          <th className="text-right">Actas</th>
          <th className="text-right">% del período</th>
          <th className="text-right">Siguen abiertas</th>
          <th className="text-right">Cerradas</th>
        </tr>
      </thead>
      <tbody>
        {filas.length === 0 ? (
          <tr>
            <td colSpan={5} className="py-8 text-center text-sm text-[#697580]">
              Sin registros en este período.
            </td>
          </tr>
        ) : (
          filas.map((c) => (
            <tr key={c.categoria}>
              <td className="font-semibold">{c.categoria}</td>
              <td className="text-right font-bold">{c.actas}</td>
              <td className="text-right font-semibold text-[#751b24]">
                {formatearPorcentaje(c.porcentaje)}
              </td>
              <td className="text-right">{c.abiertas}</td>
              <td className="text-right">{c.cerradas}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Square,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  ESTADO_ASISTENCIA_LABELS,
  ESTADO_BOMBERO_LABELS,
  normalizarBusqueda,
} from '@/lib/domain/constants';
import { formatearFecha, formatearFechaHora, hoyManagua } from '@/lib/domain/datetime';
import type { AsistenciaRow, EstadoAsistencia, TurnoGuardiaResumen } from '@/lib/domain/types';
import { useCabinaRealtime } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

interface GuardiaResponse {
  turnoActivo: TurnoGuardiaResumen | null;
  asistencia: AsistenciaRow[];
  historial: Omit<TurnoGuardiaResumen, 'presentesIds'>[];
}

const ESTADOS_RAPIDOS: EstadoAsistencia[] = [
  'PRESENTE',
  'FRANCO',
  'PERMISO',
  'REPOSO',
  'VACACIONES',
  'AUSENTE',
];

function tonoAsistencia(e: EstadoAsistencia): 'ok' | 'warning' | 'danger' | 'neutral' {
  if (e === 'PRESENTE') return 'ok';
  if (e === 'AUSENTE') return 'danger';
  if (e === 'PERMISO' || e === 'REPOSO' || e === 'VACACIONES') return 'warning';
  return 'neutral';
}

export function GuardiaView() {
  const [data, setData] = useState<GuardiaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [updatingBomberoId, setUpdatingBomberoId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [buscar, setBuscar] = useState('');
  const [filtroCompania, setFiltroCompania] = useState('');
  const [filtroEscuadra, setFiltroEscuadra] = useState<'TODAS' | 'A' | 'B'>('TODAS');
  const [filtroAsist, setFiltroAsist] = useState<'TODOS' | EstadoAsistencia>('TODOS');
  const [obsTurno, setObsTurno] = useState('');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<GuardiaResponse>('/api/guardia');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar la guardia activa.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCabinaRealtime({
    tablas: ['turno_guardia', 'turno_asistencia', 'bombero'],
    onChange: () => {
      void cargar(true);
    },
  });

  async function iniciarTurno(escuadra: 'A' | 'B') {
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/guardia', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'iniciar',
          escuadra,
          fecha: hoyManagua(),
          observaciones: obsTurno.trim() || null,
        }),
      });
      setObsTurno('');
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la guardia.');
    } finally {
      setBusyAction(false);
    }
  }

  async function cerrarTurno() {
    if (!data?.turnoActivo || busyAction) return;
    if (!window.confirm(`¿Cerrar la guardia activa de Escuadra ${data.turnoActivo.escuadra}?`)) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/guardia', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'cerrar',
          turno_id: data.turnoActivo.id,
          observaciones: obsTurno.trim() || null,
        }),
      });
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la guardia.');
    } finally {
      setBusyAction(false);
    }
  }

  async function cambiarAsistencia(row: AsistenciaRow, estado: EstadoAsistencia) {
    if (!data?.turnoActivo || updatingBomberoId !== null) return;
    setUpdatingBomberoId(row.bombero_id);
    setError(null);
    try {
      await apiFetch('/api/guardia', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'asistencia',
          turno_id: data.turnoActivo.id,
          bombero_id: row.bombero_id,
          estado,
        }),
      });
      // Actualización optimista inmediata seguida de sincronización
      setData((prev) =>
        prev
          ? {
              ...prev,
              asistencia: prev.asistencia.map((a) =>
                a.bombero_id === row.bombero_id ? { ...a, estado_asistencia: estado } : a,
              ),
            }
          : prev,
      );
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la asistencia.');
    } finally {
      setUpdatingBomberoId(null);
    }
  }

  const asistencia = useMemo(() => data?.asistencia ?? [], [data]);
  const presentes = useMemo(
    () => asistencia.filter((a) => a.estado_asistencia === 'PRESENTE'),
    [asistencia],
  );
  const presentesDisponibles = useMemo(
    () => presentes.filter((a) => a.estado_operativo === 'DISPONIBLE'),
    [presentes],
  );
  const presentesEnSalida = useMemo(
    () => presentes.filter((a) => a.estado_operativo === 'EN_EMERGENCIA' || a.estado_operativo === 'EN_SERVICIO'),
    [presentes],
  );

  const companiasDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const a of asistencia) {
      if (a.compania) set.add(a.compania);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [asistencia]);

  const filtrados = useMemo(() => {
    const q = normalizarBusqueda(buscar).replace(/#/g, ' ').trim();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return asistencia.filter((a) => {
      if (filtroCompania && a.compania !== filtroCompania) return false;
      if (filtroEscuadra !== 'TODAS' && a.escuadra !== filtroEscuadra) return false;
      if (filtroAsist !== 'TODOS' && a.estado_asistencia !== filtroAsist) return false;
      if (tokens.length === 0) return true;
      const txt = normalizarBusqueda(
        `${a.numero_carnet ?? ''} ${a.nombre} ${a.apellido} ${a.rango} ${a.compania ?? ''} ${a.escuadra ?? ''}`,
      );
      return tokens.every((t) => txt.includes(t));
    });
  }, [asistencia, buscar, filtroAsist, filtroCompania, filtroEscuadra]);

  const turno = data?.turnoActivo ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">OPERACIONES DE ESTACIÓN</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Control de guardia y pase de lista
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Define la escuadra de turno y confirma quién está presente en la estación. Despacho filtrará
            automáticamente al personal en guardia.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          disabled={loading}
          className="bcbm-btn bcbm-btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Panel de guardia activa / inicio rápido */}
      <div className="bcbm-card border-l-4 border-l-[#651a21] p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            {turno ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge label={`GUARDIA ACTIVA · ESCUADRA ${turno.escuadra}`} tone="ok" />
                  <span className="text-xs font-semibold text-[#5a6a77]">
                    Fecha {formatearFecha(turno.fecha)} · Iniciada {formatearFechaHora(turno.iniciado_en)}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#20282f]">
                  {presentes.length} presentes en guardia · {presentesDisponibles.length} disponibles en
                  estación · {presentesEnSalida.length} en salida
                </h2>
                <p className="text-xs text-[#697580]">
                  Al despachar unidades en Emergencias o Despacho, se mostrará por defecto solo el personal
                  marcado como <strong>Presente</strong>.
                </p>
              </>
            ) : (
              <>
                <Badge label="SIN GUARDIA ACTIVA" tone="warning" />
                <h2 className="font-display text-xl font-bold text-[#20282f]">
                  Inicia el pase de lista del turno actual
                </h2>
                <p className="text-xs text-[#697580]">
                  Al iniciar la guardia de Escuadra A o B, sus integrantes activos quedan pre-marcados como
                  Presente y los demás como Franco (editable en 1 clic).
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void iniciarTurno('A')}
              className={`bcbm-btn ${turno?.escuadra === 'A' ? 'bcbm-btn-secondary' : 'bcbm-btn-primary'}`}
            >
              {busyAction ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              <span>{turno ? 'Relevar a Escuadra A' : 'Iniciar Escuadra A'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void iniciarTurno('B')}
              className={`bcbm-btn ${turno?.escuadra === 'B' ? 'bcbm-btn-secondary' : 'bcbm-btn-primary'}`}
            >
              {busyAction ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              <span>{turno ? 'Relevar a Escuadra B' : 'Iniciar Escuadra B'}</span>
            </button>
            {turno && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void cerrarTurno()}
                className="bcbm-btn bcbm-btn-danger"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Cerrar guardia</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 max-w-xl">
          <input
            type="text"
            className="bcbm-input text-xs"
            placeholder="Nota opcional para el inicio o cierre de guardia (ej. relevo sin novedad)…"
            value={obsTurno}
            onChange={(e) => setObsTurno(e.target.value)}
          />
        </div>
      </div>

      {/* KPIs rápidos */}
      {turno && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="bcbm-card p-4">
            <div className="text-[11px] font-bold uppercase text-[#64727d]">Presentes</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#1f6b40]">{presentes.length}</div>
            <div className="text-xs text-[#697580]">Confirmados en estación</div>
          </div>
          <div className="bcbm-card p-4">
            <div className="text-[11px] font-bold uppercase text-[#64727d]">Listos para salir</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#20282f]">
              {presentesDisponibles.length}
            </div>
            <div className="text-xs text-[#697580]">Presentes y disponibles</div>
          </div>
          <div className="bcbm-card p-4">
            <div className="text-[11px] font-bold uppercase text-[#64727d]">En salida</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#b8242c]">
              {presentesEnSalida.length}
            </div>
            <div className="text-xs text-[#697580]">En emergencia o servicio</div>
          </div>
          <div className="bcbm-card p-4">
            <div className="text-[11px] font-bold uppercase text-[#64727d]">Franco / Otros</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#5a6a77]">
              {asistencia.length - presentes.length}
            </div>
            <div className="text-xs text-[#697580]">Permiso, reposo, franco o ausente</div>
          </div>
        </div>
      )}

      {/* Tabla de pase de lista en 1 clic */}
      {turno && (
        <div className="space-y-3">
          <div className="bcbm-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
                <label htmlFor="guardia-buscar" className="bcbm-label">
                  Buscar bombero
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
                  <input
                    id="guardia-buscar"
                    type="search"
                    className="bcbm-input pl-8"
                    placeholder="Carnet, nombre, apellido, rango o compañía…"
                    value={buscar}
                    onChange={(e) => setBuscar(e.target.value)}
                  />
                </div>
              </div>
              <div className="w-full sm:w-48">
                <label htmlFor="guardia-cia" className="bcbm-label">
                  Compañía
                </label>
                <select
                  id="guardia-cia"
                  className="bcbm-input"
                  value={filtroCompania}
                  onChange={(e) => setFiltroCompania(e.target.value)}
                >
                  <option value="">Todas las compañías</option>
                  {companiasDisponibles.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-[calc(50%-6px)] sm:w-40">
                <label htmlFor="guardia-esc" className="bcbm-label">
                  Escuadra
                </label>
                <select
                  id="guardia-esc"
                  className="bcbm-input"
                  value={filtroEscuadra}
                  onChange={(e) => setFiltroEscuadra(e.target.value as 'TODAS' | 'A' | 'B')}
                >
                  <option value="TODAS">Todas</option>
                  <option value="A">Escuadra A</option>
                  <option value="B">Escuadra B</option>
                </select>
              </div>
              <div className="w-[calc(50%-6px)] sm:w-44">
                <label htmlFor="guardia-est" className="bcbm-label">
                  Asistencia
                </label>
                <select
                  id="guardia-est"
                  className="bcbm-input"
                  value={filtroAsist}
                  onChange={(e) => setFiltroAsist(e.target.value as 'TODOS' | EstadoAsistencia)}
                >
                  <option value="TODOS">Todos los estados</option>
                  {ESTADOS_RAPIDOS.map((est) => (
                    <option key={est} value={est}>
                      {ESTADO_ASISTENCIA_LABELS[est]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pb-2 text-xs text-[#697580]">
                {filtrados.length} de {asistencia.length} activos
              </div>
            </div>
          </div>

          <div className="bcbm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>Bombero</th>
                    <th>Compañía / Escuadra</th>
                    <th>Estado operativo</th>
                    <th>Asistencia actual</th>
                    <th>Marcar en 1 clic</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-[#697580]">
                        No hay personal que coincida con el filtro actual.
                      </td>
                    </tr>
                  ) : (
                    filtrados.map((row) => {
                      const busy = updatingBomberoId === row.bombero_id;
                      return (
                        <tr key={row.bombero_id}>
                          <td>
                            <div className="flex items-center gap-1.5 font-semibold text-[#20282f]">
                              {row.numero_carnet && (
                                <span className="rounded bg-[#f8e7e8] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#751b24]">
                                  #{row.numero_carnet}
                                </span>
                              )}
                              <span>
                                {row.rango} {row.nombre} {row.apellido}
                              </span>
                            </div>
                          </td>
                          <td className="text-xs text-[#546470]">
                            {row.compania || 'Sin compañía'} · Escuadra {row.escuadra || '—'}
                          </td>
                          <td>
                            <Badge
                              label={ESTADO_BOMBERO_LABELS[row.estado_operativo]}
                              tone={
                                row.estado_operativo === 'DISPONIBLE'
                                  ? 'ok'
                                  : row.estado_operativo === 'EN_EMERGENCIA'
                                    ? 'danger'
                                    : 'warning'
                              }
                            />
                          </td>
                          <td>
                            <Badge
                              label={ESTADO_ASISTENCIA_LABELS[row.estado_asistencia]}
                              tone={tonoAsistencia(row.estado_asistencia)}
                            />
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {ESTADOS_RAPIDOS.map((est) => {
                                const activo = row.estado_asistencia === est;
                                return (
                                  <button
                                    key={est}
                                    type="button"
                                    disabled={busy || activo}
                                    onClick={() => void cambiarAsistencia(row, est)}
                                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                                      activo
                                        ? est === 'PRESENTE'
                                          ? 'bg-[#1f6b40] text-white'
                                          : 'bg-[#651a21] text-white'
                                        : 'border border-[#d8dfe5] bg-white text-[#465560] hover:bg-[#edf1f4]'
                                    } disabled:cursor-default`}
                                  >
                                    {est === 'PRESENTE' && activo ? (
                                      <span className="inline-flex items-center gap-1">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Presente
                                      </span>
                                    ) : (
                                      ESTADO_ASISTENCIA_LABELS[est].split(' ')[0]
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Historial de guardias */}
      <div className="bcbm-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#a6232a]" />
          <h3 className="font-display text-lg font-bold text-[#20282f]">Historial reciente de guardias</h3>
        </div>
        {(data?.historial ?? []).length === 0 ? (
          <p className="text-sm text-[#697580]">Aún no hay turnos registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Estado</th>
                  <th>Fecha</th>
                  <th>Escuadra</th>
                  <th>Iniciada</th>
                  <th>Cerrada</th>
                  <th>Registró</th>
                  <th>Observaciones</th>
                </tr>
              </thead>
              <tbody>
                {(data?.historial ?? []).map((h) => (
                  <tr key={h.id}>
                    <td>
                      <Badge label={h.activo ? 'Activa' : 'Cerrada'} tone={h.activo ? 'ok' : 'neutral'} />
                    </td>
                    <td className="whitespace-nowrap">{formatearFecha(h.fecha)}</td>
                    <td className="font-bold">Escuadra {h.escuadra}</td>
                    <td className="whitespace-nowrap">{formatearFechaHora(h.iniciado_en)}</td>
                    <td className="whitespace-nowrap">{formatearFechaHora(h.cerrado_en, 'En curso')}</td>
                    <td>{h.iniciado_por_username || '—'}</td>
                    <td className="text-xs text-[#546470]">{h.observaciones || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

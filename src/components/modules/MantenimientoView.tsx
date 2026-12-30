'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_EQUIPO_LABELS } from '@/lib/domain/constants';
import { formatearFecha, hoyManagua } from '@/lib/domain/datetime';
import type { EquipoRow, MantenimientoRow, Rol } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { EvidenciasPanel } from '@/components/ui/EvidenciasPanel';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

interface AlertaMant {
  equipo_id: number;
  equipo_nombre: string;
  fecha: string;
  proxima_fecha: string;
  descripcion: string;
  vencido: boolean;
}

export function MantenimientoView() {
  const [rol, setRol] = useState<Rol>('BOMBERO');
  const [equipos, setEquipos] = useState<EquipoRow[]>([]);
  const [equipoId, setEquipoId] = useState('');
  const [historial, setHistorial] = useState<MantenimientoRow[]>([]);
  const [alertas, setAlertas] = useState<AlertaMant[]>([]);
  const [selectedMant, setSelectedMant] = useState<MantenimientoRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Form
  const [fecha, setFecha] = useState(hoyManagua());
  const [descripcion, setDescripcion] = useState('');
  const [proximaFecha, setProximaFecha] = useState('');

  const esAdmin = rol === 'ADMIN';

  const cargar = useCallback(async (eqId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const target = eqId !== undefined ? eqId : equipoId;
      const qs = target ? `?equipoId=${encodeURIComponent(target)}` : '';
      const res = await apiFetch<{
        rol: Rol;
        equipos: EquipoRow[];
        historial: MantenimientoRow[];
        alertas: AlertaMant[];
      }>(`/api/mantenimiento${qs}`);
      setRol(res.rol);
      setEquipos(res.equipos);
      setHistorial(res.historial);
      setAlertas(res.alertas);
      setSelectedMant(res.historial[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar mantenimiento.');
    } finally {
      setLoading(false);
    }
  }, [equipoId]);

  useEffect(() => {
    void cargar('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    if (!esAdmin || saving) return;
    if (!equipoId) {
      setError('Selecciona un equipo antes de registrar el mantenimiento.');
      return;
    }
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/mantenimiento', {
        method: 'POST',
        body: JSON.stringify({
          equipo_id: Number(equipoId),
          fecha,
          descripcion,
          proxima_fecha: proximaFecha || null,
        }),
      });
      setOkMsg(res.mensaje);
      setFecha(hoyManagua());
      setDescripcion('');
      setProximaFecha('');
      await cargar(equipoId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el mantenimiento.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
            CUIDADO DE LOS RECURSOS
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Mantenimiento
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Consulta el historial de trabajos, alertas de revisiones vencidas o próximas y registra
            nuevas intervenciones.
          </p>
        </div>
        <button
          type="button"
          onClick={() => cargar(equipoId)}
          disabled={loading}
          className="bcbm-btn bcbm-btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Alertas de vencimientos y próximos 30 días */}
      {alertas.length > 0 && (
        <div className="bcbm-card border-[#f0db9d] bg-[#fffdf5] p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#88661a]">
            <AlertTriangle className="h-4 w-4" />
            <span>
              Alertas de mantenimiento ({alertas.filter((a) => a.vencido).length} vencidos ·{' '}
              {alertas.filter((a) => !a.vencido).length} próximos 30 días)
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {alertas.map((a) => (
              <button
                key={a.equipo_id}
                type="button"
                onClick={() => {
                  const idStr = String(a.equipo_id);
                  setEquipoId(idStr);
                  void cargar(idStr);
                }}
                className="flex items-center gap-2 rounded-md border border-[#e7d8b0] bg-white px-3 py-1.5 text-xs hover:border-[#b8242c]"
              >
                <Badge label={a.vencido ? 'Vencido' : 'Programado'} />
                <span className="font-semibold text-[#20282f]">{a.equipo_nombre}</span>
                <span className="text-[#697580]">{formatearFecha(a.proxima_fecha)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Selector de equipo */}
      <div className="bcbm-card flex flex-wrap items-end gap-3 p-4">
        <div className="w-full sm:flex-1 min-w-0 sm:min-w-[220px]">
          <label htmlFor="mant-eq" className="bcbm-label">
            Equipo seleccionado
          </label>
          <SearchableSelect
            id="mant-eq"
            value={equipoId}
            enableGroupFilter
            groupAllLabel="Todas las categorías"
            placeholder="Buscar equipo por nombre, categoría o estado…"
            searchPlaceholder="Nombre del equipo o categoría…"
            onChange={(val) => {
              setEquipoId(val);
              void cargar(val);
            }}
            options={equipos.map((eq) => ({
              value: String(eq.id),
              label: eq.nombre,
              sublabel: eq.categoria,
              group: eq.categoria,
              tag: {
                text: ESTADO_EQUIPO_LABELS[eq.estado],
                tone: eq.estado === 'OPERATIVO' ? 'ok' : eq.estado === 'EN_REPARACION' ? 'warning' : 'neutral',
              },
              searchText: `${eq.nombre} ${eq.categoria} ${ESTADO_EQUIPO_LABELS[eq.estado]}`,
            }))}
          />
        </div>
        <button
          type="button"
          onClick={() => cargar(equipoId)}
          disabled={!equipoId || loading}
          className="bcbm-btn bcbm-btn-primary w-full sm:w-auto"
        >
          Consultar historial
        </button>
      </div>

      <div className={`grid grid-cols-1 gap-5 ${esAdmin ? 'xl:grid-cols-[1.35fr_1fr]' : ''}`}>
        {/* Historial */}
        <div className="bcbm-card flex flex-col p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#25313b]">Historial de trabajos</h2>
            <span className="text-xs text-[#697580]">
              {historial.length === 1 ? '1 registro' : `${historial.length} registros`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Trabajo realizado</th>
                  <th>Próxima fecha</th>
                  <th>Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#697580]">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    </td>
                  </tr>
                ) : !equipoId ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-[#697580]">
                      Selecciona un equipo arriba para consultar su historial.
                    </td>
                  </tr>
                ) : historial.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-[#697580]">
                      Este equipo aún no tiene trabajos de mantenimiento registrados.
                    </td>
                  </tr>
                ) : (
                  historial.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedMant(m)}
                      className={`cursor-pointer ${selectedMant?.id === m.id ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="whitespace-nowrap font-semibold">{formatearFecha(m.fecha)}</td>
                      <td className="max-w-[280px] truncate">{m.descripcion}</td>
                      <td className="whitespace-nowrap">
                        {m.proxima_fecha ? formatearFecha(m.proxima_fecha) : 'Sin programar'}
                      </td>
                      <td>{m.registrado_por_username}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-md bg-[#f5f7fa] p-3 text-xs text-[#42505b]">
            <div className="font-bold text-[#20282f]">Descripción completa</div>
            <p className="mt-1 whitespace-pre-wrap">
              {selectedMant
                ? selectedMant.descripcion
                : 'Selecciona una fila del historial para leer el detalle completo.'}
            </p>
          </div>

          {selectedMant && (
            <EvidenciasPanel
              key={`mant-ev-${selectedMant.id}`}
              entidad="MANTENIMIENTO"
              entidadId={selectedMant.id}
              puedeSubir={esAdmin}
            />
          )}
        </div>

        {/* Registrar mantenimiento (ADMIN) */}
        {esAdmin && (
          <div className="bcbm-card p-5">
            <h2 className="font-display text-lg font-bold text-[#20282f]">
              Registrar mantenimiento
            </h2>
            <p className="mt-1 text-xs text-[#697580]">
              El trabajo se asociará al equipo seleccionado arriba (no disponible para equipos dados
              de baja).
            </p>

            <form onSubmit={registrar} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="m-fecha" className="bcbm-label">
                  Fecha del trabajo *
                </label>
                <input
                  id="m-fecha"
                  type="date"
                  max={hoyManagua()}
                  className="bcbm-input"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="m-desc" className="bcbm-label">
                  Descripción del trabajo *
                </label>
                <textarea
                  id="m-desc"
                  rows={5}
                  maxLength={5000}
                  className="bcbm-input"
                  placeholder="Describe la revisión, calibración, limpieza o reparación realizada…"
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="m-prox" className="bcbm-label">
                  Próximo mantenimiento (opcional)
                </label>
                <input
                  id="m-prox"
                  type="date"
                  min={fecha}
                  className="bcbm-input"
                  value={proximaFecha}
                  onChange={(e) => setProximaFecha(e.target.value)}
                />
              </div>
              <div className="space-y-2 border-t border-[#e7ebee] pt-4">
                <button
                  type="submit"
                  disabled={saving || !equipoId}
                  className="bcbm-btn bcbm-btn-primary w-full"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Registrar mantenimiento</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFecha(hoyManagua());
                    setDescripcion('');
                    setProximaFecha('');
                  }}
                  className="bcbm-btn bcbm-btn-secondary w-full"
                >
                  Limpiar formulario
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

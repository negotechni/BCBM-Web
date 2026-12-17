'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { formatearFechaHora } from '@/lib/domain/datetime';
import type { AuditLogRow } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';

const TABLAS_AUDITORIA = [
  { id: 'emergencia', label: 'Emergencias / Actas' },
  { id: 'salida_unidad', label: 'Salidas y Despacho' },
  { id: 'unidad', label: 'Unidades / Flota' },
  { id: 'bombero', label: 'Personal / Bomberos' },
  { id: 'usuario', label: 'Usuarios y Roles' },
  { id: 'equipo', label: 'Equipos' },
  { id: 'mantenimiento_equipo', label: 'Mantenimiento de Equipos' },
  { id: 'turno_guardia', label: 'Guardias / Turnos' },
  { id: 'hidrante', label: 'Hidrantes' },
  { id: 'relevo_turno', label: 'Relevos de Turno' },
  { id: 'libro_novedad', label: 'Libro de Novedades' },
  { id: 'bitacora_unidad', label: 'Bitácora Vehicular' },
  { id: 'evidencia_adjunto', label: 'Evidencias Adjuntas' },
];

function tonoAccion(a: AuditLogRow['accion']): 'ok' | 'warning' | 'danger' {
  if (a === 'INSERT') return 'ok';
  if (a === 'UPDATE') return 'warning';
  return 'danger';
}

function etiquetaAccion(a: AuditLogRow['accion']): string {
  if (a === 'INSERT') return 'Creación';
  if (a === 'UPDATE') return 'Modificación';
  return 'Eliminación';
}

export function AuditoriaView() {
  const [registros, setRegistros] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tabla, setTabla] = useState('');
  const [accion, setAccion] = useState('');
  const [actor, setActor] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [detalle, setDetalle] = useState<AuditLogRow | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (tabla) qs.set('tabla', tabla);
      if (accion) qs.set('accion', accion);
      if (actor.trim()) qs.set('actor', actor.trim());
      if (desde) qs.set('desde', desde);
      if (hasta) qs.set('hasta', hasta);
      const res = await apiFetch<{ registros: AuditLogRow[] }>(`/api/auditoria?${qs.toString()}`);
      setRegistros(res.registros);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar la auditoría.');
    } finally {
      setLoading(false);
    }
  }, [accion, actor, desde, hasta, tabla]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const camposCambiados = useMemo(() => {
    if (!detalle) return [];
    const oldObj = detalle.datos_anteriores ?? {};
    const newObj = detalle.datos_nuevos ?? {};
    const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)])).sort();
    return keys
      .map((k) => {
        const prev = oldObj[k];
        const next = newObj[k];
        const changed = JSON.stringify(prev) !== JSON.stringify(next);
        return { key: k, prev, next, changed };
      })
      .filter((row) => detalle.accion !== 'UPDATE' || row.changed);
  }, [detalle]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
            TRAZABILIDAD Y RESPALDO LEGAL
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Auditoría inmutable del sistema
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Registro automático a nivel de base de datos (solo lectura) de cada alta, cambio y
            eliminación en actas, despachos, personal, flota, roles y evidencias.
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

      {/* Filtros */}
      <div className="bcbm-card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="aud-tab" className="bcbm-label">
              Módulo / Tabla
            </label>
            <select
              id="aud-tab"
              className="bcbm-input"
              value={tabla}
              onChange={(e) => setTabla(e.target.value)}
            >
              <option value="">Todos</option>
              {TABLAS_AUDITORIA.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="aud-acc" className="bcbm-label">
              Acción
            </label>
            <select
              id="aud-acc"
              className="bcbm-input"
              value={accion}
              onChange={(e) => setAccion(e.target.value)}
            >
              <option value="">Todas</option>
              <option value="INSERT">Creación</option>
              <option value="UPDATE">Modificación</option>
              <option value="DELETE">Eliminación</option>
            </select>
          </div>
          <div>
            <label htmlFor="aud-usr" className="bcbm-label">
              Usuario
            </label>
            <input
              id="aud-usr"
              className="bcbm-input"
              placeholder="Ej. admin"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="aud-d" className="bcbm-label">
              Desde
            </label>
            <input
              id="aud-d"
              type="date"
              className="bcbm-input"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="aud-h" className="bcbm-label">
              Hasta
            </label>
            <input
              id="aud-h"
              type="date"
              className="bcbm-input"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void cargar()}
              disabled={loading}
              className="bcbm-btn bcbm-btn-primary w-full"
            >
              Consultar
            </button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-[#697580]">
          <ShieldAlert className="h-3.5 w-3.5 text-[#651a21]" />
          <span>
            Mostrando últimos {registros.length} eventos (máx. 150 por consulta) · Ningún usuario puede
            editar ni borrar esta bitácora.
          </span>
        </div>
      </div>

      {/* Tabla */}
      <div className="bcbm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="bcbm-table">
            <thead>
              <tr>
                <th>Fecha y hora (Managua)</th>
                <th>Acción</th>
                <th>Módulo / Tabla</th>
                <th>Registro ID</th>
                <th>Usuario / Rol</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#697580]">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                  </td>
                </tr>
              ) : registros.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#697580]">
                    No hay eventos de auditoría para estos filtros.
                  </td>
                </tr>
              ) : (
                registros.map((r) => {
                  const tabLabel = TABLAS_AUDITORIA.find((t) => t.id === r.tabla)?.label ?? r.tabla;
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap font-mono text-xs">
                        {formatearFechaHora(r.fecha_hora)}
                      </td>
                      <td>
                        <Badge label={etiquetaAccion(r.accion)} tone={tonoAccion(r.accion)} />
                      </td>
                      <td className="font-semibold">{tabLabel}</td>
                      <td className="font-mono text-xs">#{r.registro_id || '—'}</td>
                      <td className="whitespace-nowrap text-xs">
                        <strong>{r.actor_username || 'sistema'}</strong>
                        {r.actor_rol ? ` (${r.actor_rol})` : ''}
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setDetalle(r)}
                          className="bcbm-btn bcbm-btn-secondary px-2.5 py-1 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Ver cambios</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Diff */}
      <Modal
        open={Boolean(detalle)}
        onClose={() => setDetalle(null)}
        title={
          detalle
            ? `${etiquetaAccion(detalle.accion)} en ${detalle.tabla} (#${detalle.registro_id || '—'})`
            : 'Detalle de auditoría'
        }
        subtitle={
          detalle
            ? `${formatearFechaHora(detalle.fecha_hora)} · Actor: ${detalle.actor_username || 'sistema'}${detalle.actor_rol ? ` (${detalle.actor_rol})` : ''}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          <button type="button" onClick={() => setDetalle(null)} className="bcbm-btn bcbm-btn-secondary">
            Cerrar
          </button>
        }
      >
        {detalle && (
          <div className="overflow-x-auto rounded-md border border-[#e2e7eb]">
            <table className="bcbm-table text-xs">
              <thead>
                <tr>
                  <th>Campo</th>
                  <th>Valor anterior</th>
                  <th>Valor nuevo</th>
                </tr>
              </thead>
              <tbody>
                {camposCambiados.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-[#697580]">
                      Sin cambios de valores registrados.
                    </td>
                  </tr>
                ) : (
                  camposCambiados.map((c) => (
                    <tr key={c.key} className={c.changed ? 'bg-[#fffcf2]' : ''}>
                      <td className="font-mono font-bold text-[#34414c]">{c.key}</td>
                      <td className="max-w-[260px] break-all font-mono text-[11px] text-[#ab252d]">
                        {c.prev === undefined ? '—' : JSON.stringify(c.prev)}
                      </td>
                      <td className="max-w-[260px] break-all font-mono text-[11px] text-[#1f6b40]">
                        {c.next === undefined ? '—' : JSON.stringify(c.next)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

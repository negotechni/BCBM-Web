'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  MapPinCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  estadoMovimientoSalida,
  MESES_ES,
  nombreTipoServicio,
  normalizarBusqueda,
} from '@/lib/domain/constants';
import {
  ahoraManaguaIso,
  formatearFechaHora,
  mesAnioActualManagua,
} from '@/lib/domain/datetime';
import type { DespachoCatalogos, SalidaView } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { DateTimeInput } from '@/components/ui/DateTimeInput';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';

export function DespachoView({
  otros = false,
  actaFija = null,
  onMutated,
}: {
  otros?: boolean;
  actaFija?: number | null;
  onMutated?: () => void;
}) {
  const actual = useMemo(() => mesAnioActualManagua(), []);
  const [mes, setMes] = useState(actual.mes);
  const [anio, setAnio] = useState(actual.anio);
  const [soloActivas, setSoloActivas] = useState(false);
  const [buscar, setBuscar] = useState('');

  const [salidas, setSalidas] = useState<SalidaView[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Modal nueva salida / servicio
  const [modalNueva, setModalNueva] = useState(false);
  const [catalogos, setCatalogos] = useState<DespachoCatalogos | null>(null);
  const [cargandoCat, setCargandoCat] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [emergenciaId, setEmergenciaId] = useState<string>(actaFija ? String(actaFija) : '');
  const [departamento, setDepartamento] = useState('');
  const [tipoServicio, setTipoServicio] = useState('');
  const [detalleTexto, setDetalleTexto] = useState('');
  const [unidadId, setUnidadId] = useState('');
  const [operadorId, setOperadorId] = useState('');
  const [jefeId, setJefeId] = useState('');
  const [participantes, setParticipantes] = useState<number[]>([]);
  const [fechaSalida, setFechaSalida] = useState(ahoraManaguaIso());

  // Modal movimiento (llegada / retorno / entrada)
  const [modalMov, setModalMov] = useState<{
    esLlegada: boolean;
    salida: SalidaView;
  } | null>(null);
  const [fechaMov, setFechaMov] = useState(ahoraManaguaIso());
  const [movError, setMovError] = useState<string | null>(null);
  const [movSubmitting, setMovSubmitting] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (actaFija) {
        qs.set('actaId', String(actaFija));
      } else {
        qs.set('otros', String(otros));
        qs.set('activas', String(soloActivas));
        qs.set('mes', String(mes));
        qs.set('anio', String(anio));
      }
      const data = await apiFetch<{ salidas: SalidaView[] }>(`/api/despacho?${qs.toString()}`);
      setSalidas(data.salidas);
      setSelectedId((prev) =>
        prev && data.salidas.some((s) => s.id === prev) ? prev : (data.salidas[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar las salidas.');
    } finally {
      setLoading(false);
    }
  }, [actaFija, anio, mes, otros, soloActivas]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const filtradas = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    if (!q) return salidas;
    return salidas.filter((s) => {
      const act = otros
        ? `Servicio #${s.otro_servicio_id}`
        : s.numero_acta
          ? `Acta ${s.numero_acta}`
          : `Emergencia #${s.emergencia_id}`;
      const texto = [
        act,
        s.unidad_codigo,
        s.operador.nombre,
        s.jefe?.nombre ?? '',
        s.participantes.map((p) => p.nombre).join(' '),
        s.escuadra_departamento ?? '',
        nombreTipoServicio(s.tipo_servicio),
        s.detalle ?? '',
      ].join(' ');
      return normalizarBusqueda(texto).includes(q);
    });
  }, [buscar, otros, salidas]);

  const seleccionada = useMemo(
    () => filtradas.find((s) => s.id === selectedId) ?? null,
    [filtradas, selectedId],
  );

  async function abrirNuevaSalida() {
    setFormError(null);
    setCargandoCat(true);
    setModalNueva(true);
    setEmergenciaId(actaFija ? String(actaFija) : '');
    setDepartamento('');
    setTipoServicio('');
    setDetalleTexto('');
    setUnidadId('');
    setOperadorId('');
    setJefeId('');
    setParticipantes([]);
    setFechaSalida(ahoraManaguaIso());
    try {
      const cat = await apiFetch<DespachoCatalogos>('/api/despacho/catalogos');
      setCatalogos(cat);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudieron cargar los catálogos.');
    } finally {
      setCargandoCat(false);
    }
  }

  const unidadesDisponibles = useMemo(
    () => (catalogos?.unidades ?? []).filter((u) => u.estado === 'DISPONIBLE'),
    [catalogos],
  );

  const operadoresAutorizados = useMemo(() => {
    if (!catalogos || !unidadId) return [];
    const uid = Number(unidadId);
    const todas = new Set(catalogos.operadorTodasIds);
    return catalogos.personal.filter(
      (p) => todas.has(p.id) || (catalogos.operadorUnidades[p.id] ?? []).includes(uid),
    );
  }, [catalogos, unidadId]);

  useEffect(() => {
    if (!operadoresAutorizados.some((p) => String(p.id) === operadorId)) {
      setOperadorId('');
    }
  }, [operadoresAutorizados, operadorId]);

  async function guardarNuevaSalida(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    if (!unidadId || !operadorId || (!otros && !emergenciaId)) {
      setFormError('Selecciona unidad, operador y emergencia cuando corresponda.');
      return;
    }
    if (otros && (!departamento || !tipoServicio || !detalleTexto.trim())) {
      setFormError('Completa departamento/escuadra, tipo de gestión y detalle del servicio.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/despacho', {
        method: 'POST',
        body: JSON.stringify({
          otros,
          emergencia_id: otros ? undefined : Number(emergenciaId),
          escuadra_departamento: otros ? departamento : undefined,
          tipo_servicio: otros ? tipoServicio : undefined,
          detalle: otros ? detalleTexto.trim() : undefined,
          unidad_id: Number(unidadId),
          operador_id: Number(operadorId),
          jefe_id: jefeId ? Number(jefeId) : null,
          participantes,
          salida: fechaSalida,
        }),
      });
      setModalNueva(false);
      setOkMsg(res.mensaje);
      await cargar();
      onMutated?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo registrar la salida.');
    } finally {
      setSubmitting(false);
    }
  }

  function abrirMovimiento(salida: SalidaView, esLlegada: boolean) {
    setMovError(null);
    setFechaMov(ahoraManaguaIso());
    setModalMov({ esLlegada, salida });
  }

  async function confirmarMovimiento(e: React.FormEvent) {
    e.preventDefault();
    if (!modalMov || movSubmitting) return;
    setMovSubmitting(true);
    setMovError(null);
    try {
      const endpoint = modalMov.esLlegada
        ? `/api/despacho/${modalMov.salida.id}/llegada`
        : `/api/despacho/${modalMov.salida.id}/retorno`;
      const res = await apiFetch<{ mensaje: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ fecha: fechaMov }),
      });
      setModalMov(null);
      setOkMsg(res.mensaje);
      await cargar();
      onMutated?.();
    } catch (err) {
      setMovError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setMovSubmitting(false);
    }
  }

  const estadoSel = seleccionada ? estadoMovimientoSalida(seleccionada, otros) : null;
  const puedeLlegada = Boolean(
    seleccionada && !otros && !seleccionada.llegada && !seleccionada.retorno,
  );
  const puedeRetorno = Boolean(
    seleccionada && !seleccionada.retorno && (otros || Boolean(seleccionada.llegada)),
  );

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      {!actaFija ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
              PUESTO DE MANDO
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
              {otros ? 'Otros servicios del mes' : 'Despacho y movimientos'}
            </h1>
            <p className="text-xs sm:text-sm text-[#697580]">
              {otros
                ? 'Registra coberturas, gestiones, taller y capacitaciones con disponibilidad compartida.'
                : 'Controla las salidas, llegadas al lugar, tripulaciones y retornos de cada unidad.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cargar}
              disabled={loading}
              className="bcbm-btn bcbm-btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={abrirNuevaSalida}
              className="bcbm-btn bcbm-btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>{otros ? 'Nuevo servicio' : 'Despachar unidad'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#20282f]">
              Salidas y refuerzos del acta
            </h3>
            <p className="text-xs text-[#697580]">
              Selecciona una salida para registrar llegada o retorno independiente.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cargar}
              disabled={loading}
              className="bcbm-btn bcbm-btn-secondary text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={abrirNuevaSalida}
              className="bcbm-btn bcbm-btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Despachar refuerzo</span>
            </button>
          </div>
        </div>
      )}

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Filtros (ocultos en modo acta fija) */}
      {!actaFija && (
        <div className="bcbm-card p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <label htmlFor="desp-mes" className="bcbm-label">
                Mes
              </label>
              <select
                id="desp-mes"
                className="bcbm-input"
                value={mes}
                disabled={soloActivas}
                onChange={(e) => setMes(Number(e.target.value))}
              >
                {MESES_ES.map((m) => (
                  <option key={m.valor} value={m.valor}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label htmlFor="desp-anio" className="bcbm-label">
                Año
              </label>
              <input
                id="desp-anio"
                type="number"
                min={2000}
                max={2100}
                className="bcbm-input"
                value={anio}
                disabled={soloActivas}
                onChange={(e) => setAnio(Number(e.target.value))}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#d8dfe5] bg-[#f8f9fb] px-3 py-2 text-xs font-semibold text-[#34414c]">
              <input
                type="checkbox"
                checked={soloActivas}
                onChange={(e) => setSoloActivas(e.target.checked)}
                className="h-4 w-4 accent-[#b8242c]"
              />
              <span>Unidades fuera (todos los meses)</span>
            </label>
            <div className="relative flex-1 min-w-[210px]">
              <label htmlFor="desp-buscar" className="bcbm-label">
                Buscar en resultados
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
                <input
                  id="desp-buscar"
                  type="search"
                  className="bcbm-input pl-8"
                  placeholder="Unidad, personal, acta o detalle…"
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                />
              </div>
            </div>
            <div className="pb-2 text-xs font-medium text-[#697580]">
              {filtradas.length === 1 ? '1 registro' : `${filtradas.length} registros`}
            </div>
          </div>
        </div>
      )}

      {/* Panel contextual de la salida seleccionada: unidad, tripulación, último movimiento y siguiente paso */}
      {seleccionada && estadoSel && (
        <div className="bcbm-card border-l-4 border-l-[#b8242c] p-4">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold text-[#20282f]">
                  Unidad {seleccionada.unidad_codigo}
                </span>
                <Badge label={estadoSel.texto} tone={estadoSel.tono} />
                <span className="text-xs font-semibold text-[#697580]">
                  {otros
                    ? `Servicio #${seleccionada.otro_servicio_id} · ${nombreTipoServicio(seleccionada.tipo_servicio)}`
                    : seleccionada.numero_acta
                      ? `Acta ${seleccionada.numero_acta}`
                      : `Emergencia #${seleccionada.emergencia_id}`}
                </span>
              </div>
              <p className="text-xs text-[#42505b]">
                <strong>Operador:</strong> {seleccionada.operador.nombre}
                {seleccionada.jefe ? (
                  <>
                    {' '}· <strong>Jefe:</strong> {seleccionada.jefe.nombre}
                  </>
                ) : null}
                {' '}· <strong>Tripulación ({seleccionada.participantes.length}):</strong>{' '}
                {seleccionada.participantes.map((p) => p.nombre).join(', ')}
              </p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#697580]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  Salida: <strong className="text-[#20282f]">{formatearFechaHora(seleccionada.salida)}</strong>
                </span>
                {!otros && (
                  <span>
                    Llegada:{' '}
                    <strong className="text-[#20282f]">
                      {formatearFechaHora(seleccionada.llegada, 'Pendiente')}
                    </strong>
                  </span>
                )}
                <span>
                  {otros ? 'Entrada:' : 'Retorno:'}{' '}
                  <strong className="text-[#20282f]">
                    {formatearFechaHora(seleccionada.retorno, 'Pendiente')}
                  </strong>
                </span>
              </p>
            </div>

            <div className="flex flex-col items-start gap-1.5 lg:items-end shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {!otros && (
                  <button
                    type="button"
                    disabled={!puedeLlegada}
                    onClick={() => abrirMovimiento(seleccionada, true)}
                    className={`bcbm-btn ${puedeLlegada ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'}`}
                  >
                    <MapPinCheck className="h-4 w-4" />
                    <span>Registrar llegada de {seleccionada.unidad_codigo}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!puedeRetorno}
                  onClick={() => abrirMovimiento(seleccionada, false)}
                  className={`bcbm-btn ${puedeRetorno ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'}`}
                >
                  {seleccionada.retorno ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  <span>
                    {seleccionada.retorno
                      ? 'Movimiento completado'
                      : otros
                        ? `Registrar entrada de ${seleccionada.unidad_codigo}`
                        : `Registrar retorno de ${seleccionada.unidad_codigo}`}
                  </span>
                </button>
              </div>
              {!otros && !seleccionada.llegada && !seleccionada.retorno && (
                <span className="text-[11px] text-[#88661a]">
                  Registra primero la llegada al lugar para habilitar el retorno.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabla */}
      <div className="bcbm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="bcbm-table">
            <thead>
              <tr>
                <th>Estado</th>
                <th>Actividad</th>
                <th>Unidad</th>
                <th>{otros ? 'Salida' : 'Sale'}</th>
                {!otros && <th>Llega</th>}
                <th>{otros ? 'Entrada' : 'Retorna'}</th>
                {otros && <th>Tipo de gestión</th>}
                <th>Escuadra / Depto.</th>
                <th>Operador</th>
                <th>Jefe de unidad</th>
                <th>Participantes</th>
                <th>{otros ? 'Detalle' : 'Dirección'}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={otros ? 11 : 11} className="py-10 text-center text-[#697580]">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    <div className="mt-2 text-xs">Consultando salidas…</div>
                  </td>
                </tr>
              ) : filtradas.length === 0 ? (
                <tr>
                  <td colSpan={otros ? 11 : 11} className="py-10 text-center text-sm text-[#697580]">
                    No hay {otros ? 'servicios' : 'salidas'} para esta consulta.
                  </td>
                </tr>
              ) : (
                filtradas.map((s) => {
                  const est = estadoMovimientoSalida(s, otros);
                  const isSel = s.id === selectedId;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className={`cursor-pointer ${isSel ? 'bcbm-row-selected' : ''}`}
                    >
                      <td>
                        <Badge label={est.texto} tone={est.tono} />
                      </td>
                      <td className="font-semibold whitespace-nowrap">
                        {otros
                          ? `Servicio #${s.otro_servicio_id}`
                          : s.numero_acta
                            ? `Acta ${s.numero_acta}`
                            : `Emergencia #${s.emergencia_id}`}
                      </td>
                      <td className="font-bold whitespace-nowrap">{s.unidad_codigo}</td>
                      <td className="whitespace-nowrap">{formatearFechaHora(s.salida)}</td>
                      {!otros && (
                        <td className="whitespace-nowrap">{formatearFechaHora(s.llegada)}</td>
                      )}
                      <td className="whitespace-nowrap">{formatearFechaHora(s.retorno)}</td>
                      {otros && <td>{nombreTipoServicio(s.tipo_servicio)}</td>}
                      <td>{s.escuadra_departamento || '—'}</td>
                      <td className="whitespace-nowrap">{s.operador.nombre}</td>
                      <td className="whitespace-nowrap">{s.jefe?.nombre ?? '—'}</td>
                      <td className="max-w-[220px] truncate" title={s.participantes.map((p) => p.nombre).join(', ')}>
                        {s.participantes.map((p) => p.nombre).join(', ')}
                      </td>
                      <td className="max-w-[240px] truncate" title={s.detalle ?? ''}>
                        {s.detalle || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nueva salida / Nuevo servicio */}
      <Modal
        open={modalNueva}
        onClose={() => !submitting && setModalNueva(false)}
        title={otros ? 'Nueva salida de servicio' : 'Despachar unidad'}
        subtitle={
          otros
            ? 'La unidad y el personal quedarán en estado En servicio hasta registrar la entrada.'
            : 'La unidad y la tripulación quedarán en estado En emergencia hasta registrar su retorno.'
        }
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={submitting}
              onClick={() => setModalNueva(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-nueva-salida"
              className="bcbm-btn bcbm-btn-primary"
              disabled={submitting || cargandoCat}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Confirmar salida</span>
            </button>
          </>
        }
      >
        {cargandoCat ? (
          <div className="py-10 text-center text-sm text-[#697580]">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
            <p className="mt-2">Cargando unidades y personal disponibles…</p>
          </div>
        ) : (
          <form id="form-nueva-salida" onSubmit={guardarNuevaSalida} className="space-y-4">
            <FeedbackBanner tipo="error" mensaje={formError} />

            {/* Sección 1: Actividad */}
            <div className="space-y-3 rounded-lg border border-[#e7ebee] bg-[#fafbfc] p-3.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#a6232a]">
                1. Actividad
              </div>
              {!otros ? (
                <div>
                  <label htmlFor="sal-em" className="bcbm-label">
                    Emergencia abierta *
                  </label>
                  <select
                    id="sal-em"
                    className="bcbm-input"
                    value={emergenciaId}
                    disabled={Boolean(actaFija)}
                    onChange={(e) => setEmergenciaId(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar emergencia…</option>
                    {(catalogos?.emergencias ?? []).map((em) => (
                      <option key={em.id} value={em.id}>
                        {em.numero_acta ? `Acta ${em.numero_acta}` : `#${em.id}`} ·{' '}
                        {em.direccion || 'Sin dirección'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="sal-depto" className="bcbm-label">
                        Escuadra o departamento *
                      </label>
                      <select
                        id="sal-depto"
                        className="bcbm-input"
                        value={departamento}
                        onChange={(e) => setDepartamento(e.target.value)}
                        required
                      >
                        <option value="">Seleccionar…</option>
                        {(catalogos?.departamentos ?? []).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sal-tipo" className="bcbm-label">
                        Tipo de gestión *
                      </label>
                      <select
                        id="sal-tipo"
                        className="bcbm-input"
                        value={tipoServicio}
                        onChange={(e) => setTipoServicio(e.target.value)}
                        required
                      >
                        <option value="">Seleccionar…</option>
                        {(catalogos?.tiposServicio ?? []).map((t) => (
                          <option key={t} value={t}>
                            {nombreTipoServicio(t)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sal-detalle" className="bcbm-label">
                      Detalle del servicio *
                    </label>
                    <textarea
                      id="sal-detalle"
                      rows={3}
                      className="bcbm-input"
                      placeholder="Describe el destino, motivo o cobertura del servicio…"
                      value={detalleTexto}
                      onChange={(e) => setDetalleTexto(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Sección 2: Unidad y fecha de salida */}
            <div className="space-y-3 rounded-lg border border-[#e7ebee] bg-[#fafbfc] p-3.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#a6232a]">
                2. Unidad y hora de salida
              </div>
              <div>
                <label htmlFor="sal-unidad" className="bcbm-label">
                  Unidad disponible *
                </label>
                <select
                  id="sal-unidad"
                  className="bcbm-input"
                  value={unidadId}
                  onChange={(e) => setUnidadId(e.target.value)}
                  required
                >
                  <option value="">
                    {unidadesDisponibles.length === 0
                      ? 'Sin unidades disponibles'
                      : 'Seleccionar unidad…'}
                  </option>
                  {unidadesDisponibles.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.codigo} · {u.tipo}
                    </option>
                  ))}
                </select>
              </div>
              <DateTimeInput
                id="sal-fecha"
                label="Fecha y hora exacta de salida (Managua)"
                value={fechaSalida}
                onChange={setFechaSalida}
                required
              />
            </div>

            {/* Sección 3: Personal y tripulación */}
            <div className="space-y-3 rounded-lg border border-[#e7ebee] bg-[#fafbfc] p-3.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#a6232a]">
                3. Tripulación disponible
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sal-op" className="bcbm-label">
                    Operador autorizado *
                  </label>
                  <select
                    id="sal-op"
                    className="bcbm-input"
                    value={operadorId}
                    disabled={!unidadId}
                    onChange={(e) => setOperadorId(e.target.value)}
                    required
                  >
                    <option value="">
                      {!unidadId
                        ? 'Selecciona primero una unidad'
                        : operadoresAutorizados.length === 0
                          ? 'Sin operadores autorizados disponibles'
                          : 'Seleccionar operador…'}
                    </option>
                    {operadoresAutorizados.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sal-jefe" className="bcbm-label">
                    Jefe de unidad (opcional)
                  </label>
                  <select
                    id="sal-jefe"
                    className="bcbm-input"
                    value={jefeId}
                    onChange={(e) => setJefeId(e.target.value)}
                  >
                    <option value="">Sin jefe asignado</option>
                    {(catalogos?.personal ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="bcbm-label">
                  Otros participantes ({participantes.length} seleccionados)
                </div>
                <p className="mb-2 text-[11px] text-[#697580]">
                  Operador y jefe se incluyen automáticamente una sola vez en la tripulación.
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-[#d8dfe5] bg-white p-2.5">
                  {(catalogos?.personal ?? []).length === 0 ? (
                    <div className="text-xs text-[#697580]">No hay personal disponible.</div>
                  ) : (
                    (catalogos?.personal ?? []).map((p) => {
                      const checked = participantes.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#f5f7fa]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            className="h-3.5 w-3.5 accent-[#b8242c]"
                            onChange={(e) =>
                              setParticipantes((prev) =>
                                e.target.checked
                                  ? [...prev, p.id]
                                  : prev.filter((x) => x !== p.id),
                              )
                            }
                          />
                          <span>{p.nombre}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Registrar llegada / retorno / entrada */}
      <Modal
        open={Boolean(modalMov)}
        onClose={() => !movSubmitting && setModalMov(null)}
        title={
          modalMov?.esLlegada
            ? `Registrar llegada · ${modalMov.salida.unidad_codigo}`
            : otros
              ? `Registrar entrada · ${modalMov?.salida.unidad_codigo ?? ''}`
              : `Registrar retorno · ${modalMov?.salida.unidad_codigo ?? ''}`
        }
        subtitle={
          modalMov
            ? `Salida registrada: ${formatearFechaHora(modalMov.salida.salida)}${
                modalMov.salida.llegada
                  ? ` · Llegada: ${formatearFechaHora(modalMov.salida.llegada)}`
                  : ''
              }`
            : undefined
        }
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={movSubmitting}
              onClick={() => setModalMov(null)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-movimiento"
              className="bcbm-btn bcbm-btn-primary"
              disabled={movSubmitting}
            >
              {movSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {modalMov?.esLlegada
                  ? 'Confirmar llegada'
                  : otros
                    ? 'Confirmar entrada'
                    : 'Confirmar retorno'}
              </span>
            </button>
          </>
        }
      >
        <form id="form-movimiento" onSubmit={confirmarMovimiento} className="space-y-4">
          <FeedbackBanner tipo="error" mensaje={movError} />
          <DateTimeInput
            id="mov-fecha"
            label={
              modalMov?.esLlegada
                ? 'Fecha y hora de llegada al lugar'
                : otros
                  ? 'Fecha y hora de entrada a estación'
                  : 'Fecha y hora de retorno a estación'
            }
            value={fechaMov}
            onChange={setFechaMov}
            required
          />
        </form>
      </Modal>
    </div>
  );
}

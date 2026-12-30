'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, MinusCircle, PlusCircle, RefreshCw, Search, Truck } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  ESTADO_EQUIPO_LABELS,
  ESTADO_UNIDAD_LABELS,
  esUnidadEnSalida,
  normalizarBusqueda,
} from '@/lib/domain/constants';
import type { DotacionRow, EquipoRow, Rol, UnidadRow } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { BitacoraUnidadPanel } from './BitacoraUnidadPanel';

export function UnidadesView({ embebida = false }: { embebida?: boolean }) {
  const [rol, setRol] = useState<Rol>('BOMBERO');
  const [unidades, setUnidades] = useState<UnidadRow[]>([]);
  const [equipos, setEquipos] = useState<EquipoRow[]>([]);
  const [dotaciones, setDotaciones] = useState<DotacionRow[]>([]);
  const [tiposUnidad, setTiposUnidad] = useState<string[]>([]);

  const [buscar, setBuscar] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Campos unidad
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState<'DISPONIBLE' | 'MANTENIMIENTO'>('DISPONIBLE');

  // Dotación parcial
  const [equipoAsignarId, setEquipoAsignarId] = useState('');
  const [cantidadMover, setCantidadMover] = useState(1);
  const [dotacionSelId, setDotacionSelId] = useState<number | null>(null);
  const [moviendo, setMoviendo] = useState(false);

  const esAdmin = rol === 'ADMIN';

  const cargar = useCallback(async (mantenerId?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        rol: Rol;
        unidades: UnidadRow[];
        equipos: EquipoRow[];
        dotaciones: DotacionRow[];
        tiposUnidad: string[];
      }>('/api/unidades');
      setRol(res.rol);
      setUnidades(res.unidades);
      setEquipos(res.equipos);
      setDotaciones(res.dotaciones);
      setTiposUnidad(res.tiposUnidad);

      const targetId = mantenerId !== undefined ? mantenerId : selectedId;
      const found = targetId ? res.unidades.find((u) => u.id === targetId) : res.unidades[0];
      if (found) {
        setSelectedId(found.id);
        setCodigo(found.codigo);
        setTipo(found.tipo);
        setEstado(found.estado === 'MANTENIMIENTO' ? 'MANTENIMIENTO' : 'DISPONIBLE');
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las unidades.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void cargar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtradas = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    if (!q) return unidades;
    return unidades.filter((u) =>
      normalizarBusqueda(`${u.codigo} ${u.tipo} ${ESTADO_UNIDAD_LABELS[u.estado]}`).includes(q),
    );
  }, [buscar, unidades]);

  const seleccionada = useMemo(
    () => unidades.find((u) => u.id === selectedId) ?? null,
    [selectedId, unidades],
  );

  const enSalida = seleccionada ? esUnidadEnSalida(seleccionada.estado) : false;

  const dotacionActual = useMemo(
    () => (seleccionada ? dotaciones.filter((d) => d.unidad_id === seleccionada.id) : []),
    [dotaciones, seleccionada],
  );

  const equiposDisponibles = useMemo(
    () => equipos.filter((e) => e.estado === 'OPERATIVO' && e.disponible > 0),
    [equipos],
  );

  function seleccionarUnidad(u: UnidadRow) {
    setSelectedId(u.id);
    setCodigo(u.codigo);
    setTipo(u.tipo);
    setEstado(u.estado === 'MANTENIMIENTO' ? 'MANTENIMIENTO' : 'DISPONIBLE');
    setDotacionSelId(null);
    setError(null);
  }

  function nuevaUnidad() {
    setSelectedId(null);
    setCodigo('');
    setTipo(tiposUnidad[0] ?? '');
    setEstado('DISPONIBLE');
    setDotacionSelId(null);
    setError(null);
  }

  async function guardarUnidad(e: React.FormEvent) {
    e.preventDefault();
    if (!esAdmin || saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/unidades', {
        method: 'POST',
        body: JSON.stringify({
          id: selectedId,
          codigo,
          tipo,
          estado,
        }),
      });
      setOkMsg(res.mensaje);
      await cargar(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la unidad.');
    } finally {
      setSaving(false);
    }
  }

  async function moverDotacion(asignar: boolean) {
    if (!esAdmin || !seleccionada || moviendo) return;
    const eqId = asignar
      ? Number(equipoAsignarId)
      : dotacionActual.find((d) => d.id === dotacionSelId)?.equipo_id;

    if (!eqId) {
      setError(
        asignar
          ? 'Selecciona un recurso disponible para asignar.'
          : 'Selecciona una fila de la dotación a bordo para retirar.',
      );
      return;
    }

    setMoviendo(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/unidades/dotacion', {
        method: 'POST',
        body: JSON.stringify({
          unidad_id: seleccionada.id,
          equipo_id: eqId,
          cantidad: cantidadMover,
          asignar,
        }),
      });
      setOkMsg(res.mensaje);
      setCantidadMover(1);
      await cargar(seleccionada.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la dotación.');
    } finally {
      setMoviendo(false);
    }
  }

  const tiposOpciones = useMemo(() => {
    const set = new Set(tiposUnidad);
    if (tipo && !set.has(tipo)) set.add(tipo);
    return Array.from(set);
  }, [tipo, tiposUnidad]);

  return (
    <div className="space-y-4">
      {!embebida && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">FLOTA Y RECURSOS</div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
              Unidades y dotación
            </h1>
            <p className="text-xs sm:text-sm text-[#697580]">
              Consulta disponibilidad, tipo de unidad y gestiona la dotación parcial de herramientas
              y materiales a bordo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => cargar(selectedId)}
            disabled={loading}
            className="bcbm-btn bcbm-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      )}

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.1fr_1fr]">
        {/* Izquierda: Listado de unidades */}
        <div className="bcbm-card flex flex-col p-4">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8"
                placeholder="Buscar por código, tipo o disponibilidad…"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
            </div>
            <span className="text-xs font-medium text-[#697580]">
              {filtradas.length === 1 ? '1 unidad' : `${filtradas.length} unidades`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Tipo de unidad</th>
                  <th>Disponibilidad</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-[#697580]">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    </td>
                  </tr>
                ) : filtradas.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-[#697580]">
                      No hay unidades para mostrar.
                    </td>
                  </tr>
                ) : (
                  filtradas.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => seleccionarUnidad(u)}
                      className={`cursor-pointer ${u.id === selectedId ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="font-bold whitespace-nowrap">{u.codigo}</td>
                      <td>{u.tipo}</td>
                      <td>
                        <Badge label={ESTADO_UNIDAD_LABELS[u.estado]} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Derecha: Ficha de unidad + Dotación parcial */}
        <div className="bcbm-card flex flex-col p-5 space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#e7ebee] pb-3">
            <div className="flex items-center gap-2.5">
              <Truck className="h-5 w-5 text-[#b8242c]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#20282f]">
                  {seleccionada ? `Unidad ${seleccionada.codigo}` : 'Nueva unidad'}
                </h2>
                {seleccionada && (
                  <div className="mt-0.5 flex items-center gap-2">
                    <Badge label={ESTADO_UNIDAD_LABELS[seleccionada.estado]} />
                    <span className="text-xs text-[#697580]">
                      {dotacionActual.length}{' '}
                      {dotacionActual.length === 1 ? 'recurso a bordo' : 'recursos a bordo'}
                    </span>
                  </div>
                )}
              </div>
            </div>
            {esAdmin && (
              <button type="button" onClick={nuevaUnidad} className="bcbm-btn bcbm-btn-ghost text-xs">
                + Nueva unidad
              </button>
            )}
          </div>

          {/* Formulario de datos de unidad */}
          <form onSubmit={guardarUnidad} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="u-cod" className="bcbm-label">
                  Código *
                </label>
                <input
                  id="u-cod"
                  type="text"
                  maxLength={20}
                  className="bcbm-input"
                  placeholder="Ej. M-19"
                  value={codigo}
                  disabled={!esAdmin || enSalida}
                  onChange={(e) => setCodigo(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="u-estado" className="bcbm-label">
                  Disponibilidad *
                </label>
                {enSalida && seleccionada ? (
                  <input
                    id="u-estado"
                    type="text"
                    className="bcbm-input"
                    value={`${ESTADO_UNIDAD_LABELS[seleccionada.estado]} (controlado por despacho)`}
                    disabled
                  />
                ) : (
                  <select
                    id="u-estado"
                    className="bcbm-input"
                    value={estado}
                    disabled={!esAdmin}
                    onChange={(e) => setEstado(e.target.value as 'DISPONIBLE' | 'MANTENIMIENTO')}
                  >
                    <option value="DISPONIBLE">Disponible</option>
                    <option value="MANTENIMIENTO">Mantenimiento</option>
                  </select>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="u-tipo" className="bcbm-label">
                Tipo de unidad *
              </label>
              <select
                id="u-tipo"
                className="bcbm-input"
                value={tipo}
                disabled={!esAdmin || enSalida}
                onChange={(e) => setTipo(e.target.value)}
                required
              >
                <option value="">Seleccionar tipo de unidad…</option>
                {tiposOpciones.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {enSalida && (
              <p className="rounded bg-[#fff3d5] px-3 py-2 text-xs text-[#88661a]">
                La unidad está actualmente en salida. Registra su retorno en Despacho para editarla o
                modificar su dotación.
              </p>
            )}

            {esAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || enSalida}
                  className="bcbm-btn bcbm-btn-primary"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar unidad</span>
                </button>
              </div>
            )}
          </form>

          {/* Dotación parcial de la unidad seleccionada */}
          <div className="space-y-3 border-t border-[#e7ebee] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#25313b]">
                Recursos a bordo {seleccionada ? `de ${seleccionada.codigo}` : ''}
              </h3>
              <span className="text-xs text-[#697580]">
                {dotacionActual.reduce((s, d) => s + d.cantidad, 0)} piezas totales
              </span>
            </div>

            <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>Recurso</th>
                    <th>Categoría</th>
                    <th>Cant. a bordo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {!seleccionada ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs text-[#697580]">
                        Selecciona una unidad del listado para ver su dotación.
                      </td>
                    </tr>
                  ) : dotacionActual.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs text-[#697580]">
                        Esta unidad no tiene recursos asignados actualmente.
                      </td>
                    </tr>
                  ) : (
                    dotacionActual.map((d) => (
                      <tr
                        key={d.id}
                        onClick={() => setDotacionSelId(d.id)}
                        className={`cursor-pointer ${d.id === dotacionSelId ? 'bcbm-row-selected' : ''}`}
                      >
                        <td className="font-semibold">{d.equipo_nombre}</td>
                        <td>{d.equipo_categoria}</td>
                        <td className="font-bold">{d.cantidad}</td>
                        <td>
                          <Badge label={ESTADO_EQUIPO_LABELS[d.equipo_estado]} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {esAdmin && seleccionada && (
              <div className="space-y-3 rounded-lg border border-[#e0e5e9] bg-[#f8f9fb] p-3.5">
                <div className="text-xs font-bold text-[#34414c]">
                  Asignar desde inventario disponible o retirar de {seleccionada.codigo}
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_100px]">
                  <div>
                    <label htmlFor="dot-eq" className="bcbm-label">
                      Recursos disponibles para asignar (Operativos sin asignar)
                    </label>
                    <SearchableSelect
                      id="dot-eq"
                      value={equipoAsignarId}
                      disabled={enSalida || moviendo}
                      onChange={setEquipoAsignarId}
                      enableGroupFilter
                      groupAllLabel="Todas las categorías"
                      placeholder={
                        equiposDisponibles.length === 0
                          ? 'Sin existencias operativas disponibles'
                          : 'Buscar recurso por nombre o categoría…'
                      }
                      searchPlaceholder="Buscar recurso o categoría…"
                      options={equiposDisponibles.map((eq) => ({
                        value: String(eq.id),
                        label: eq.nombre,
                        sublabel: eq.categoria,
                        group: eq.categoria,
                        tag: { text: `Disp: ${eq.disponible}`, tone: 'ok' },
                        searchText: `${eq.nombre} ${eq.categoria}`,
                      }))}
                    />
                  </div>
                  <div>
                    <label htmlFor="dot-cant" className="bcbm-label">
                      Cantidad
                    </label>
                    <input
                      id="dot-cant"
                      type="number"
                      min={1}
                      max={100000}
                      className="bcbm-input"
                      value={cantidadMover}
                      disabled={enSalida || moviendo}
                      onChange={(e) => setCantidadMover(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={enSalida || moviendo || !equipoAsignarId}
                    onClick={() => moverDotacion(true)}
                    className="bcbm-btn bcbm-btn-secondary text-xs"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Asignar piezas</span>
                  </button>
                  <button
                    type="button"
                    disabled={enSalida || moviendo || !dotacionSelId}
                    onClick={() => moverDotacion(false)}
                    className="bcbm-btn bcbm-btn-danger text-xs"
                  >
                    <MinusCircle className="h-3.5 w-3.5" />
                    <span>Retirar de la fila seleccionada</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bitácora vehicular: combustible, kilometraje, fallas y checklist diario */}
          {seleccionada && (
            <BitacoraUnidadPanel
              key={`bit-${seleccionada.id}`}
              unidadId={seleccionada.id}
              unidadCodigo={seleccionada.codigo}
              puedeRegistrar={rol === 'ADMIN' || rol === 'DESPACHADOR'}
            />
          )}
        </div>
      </div>
    </div>
  );
}

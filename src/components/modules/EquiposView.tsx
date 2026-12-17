'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_EQUIPO_LABELS, normalizarBusqueda } from '@/lib/domain/constants';
import { formatearFecha } from '@/lib/domain/datetime';
import type { EquipoRow, EstadoEquipo, Rol } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

export function EquiposView() {
  const [rol, setRol] = useState<Rol>('BOMBERO');
  const [equipos, setEquipos] = useState<EquipoRow[]>([]);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [buscar, setBuscar] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [estado, setEstado] = useState<EstadoEquipo>('OPERATIVO');

  const esAdmin = rol === 'ADMIN';

  const cargar = useCallback(async (mantenerId?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        rol: Rol;
        equipos: EquipoRow[];
        categorias: string[];
      }>('/api/equipos');
      setRol(res.rol);
      setEquipos(res.equipos);
      setCategorias(res.categorias);

      const targetId = mantenerId !== undefined ? mantenerId : selectedId;
      const found = targetId ? res.equipos.find((e) => e.id === targetId) : null;
      if (found) seleccionar(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el inventario.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void cargar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function seleccionar(e: EquipoRow) {
    setSelectedId(e.id);
    setNombre(e.nombre);
    setCategoria(e.categoria);
    setCantidad(String(e.cantidad));
    setEstado(e.estado);
    setError(null);
  }

  function limpiar() {
    setSelectedId(null);
    setNombre('');
    setCategoria(categorias[0] ?? '');
    setCantidad('1');
    setEstado('OPERATIVO');
    setError(null);
  }

  const filtrados = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    return equipos.filter((e) => {
      if (filtroEstado && e.estado !== filtroEstado) return false;
      if (!q) return true;
      return normalizarBusqueda(
        `${e.nombre} ${e.categoria} ${ESTADO_EQUIPO_LABELS[e.estado]} ${e.unidades_asignadas}`,
      ).includes(q);
    });
  }, [buscar, equipos, filtroEstado]);

  const categoriasOpciones = useMemo(() => {
    const set = new Set(categorias);
    if (categoria && !set.has(categoria)) set.add(categoria);
    return Array.from(set);
  }, [categoria, categorias]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!esAdmin || saving) return;
    const cantNum = Number(cantidad);
    if (!Number.isInteger(cantNum) || cantNum < 0) {
      setError('La cantidad debe ser un número entero mayor o igual a 0.');
      return;
    }
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/equipos', {
        method: 'POST',
        body: JSON.stringify({
          id: selectedId,
          nombre,
          categoria,
          cantidad: cantNum,
          estado,
        }),
      });
      setOkMsg(res.mensaje);
      await cargar(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el equipo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
            GESTIÓN INSTITUCIONAL
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Inventario de equipos
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Controla existencias totales, piezas disponibles para asignar y distribución por unidad.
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

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      <div className={`grid grid-cols-1 gap-5 ${esAdmin ? 'xl:grid-cols-[1.45fr_1fr]' : ''}`}>
        <div className="bcbm-card flex flex-col p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8"
                placeholder="Buscar equipo, categoría o unidad asignada…"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
            </div>
            <select
              aria-label="Filtrar por estado"
              className="bcbm-input w-full sm:w-40"
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="OPERATIVO">Operativo</option>
              <option value="EN_REPARACION">En reparación</option>
              <option value="BAJA">De baja</option>
            </select>
            <span className="text-xs font-medium text-[#697580]">
              {filtrados.length === 1 ? '1 registro' : `${filtrados.length} registros`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Equipo</th>
                  <th>Categoría</th>
                  <th>Total</th>
                  <th>Asignadas</th>
                  <th>Disponibles</th>
                  <th>Estado</th>
                  <th>Unidades asignadas</th>
                  <th>Últ. mant.</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#697580]">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    </td>
                  </tr>
                ) : filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-sm text-[#697580]">
                      No hay equipos registrados.
                    </td>
                  </tr>
                ) : (
                  filtrados.map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => seleccionar(e)}
                      className={`cursor-pointer ${e.id === selectedId ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="font-semibold">{e.nombre}</td>
                      <td>{e.categoria}</td>
                      <td className="font-bold">{e.cantidad}</td>
                      <td>{e.asignado}</td>
                      <td className="font-semibold text-[#286846]">{e.disponible}</td>
                      <td>
                        <Badge label={ESTADO_EQUIPO_LABELS[e.estado]} />
                      </td>
                      <td className="max-w-[180px] truncate" title={e.unidades_asignadas}>
                        {e.unidades_asignadas}
                      </td>
                      <td className="whitespace-nowrap">{formatearFecha(e.ultimo_mantenimiento)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {esAdmin && (
          <div className="bcbm-card p-5">
            <div className="flex items-center justify-between border-b border-[#e7ebee] pb-3">
              <h2 className="font-display text-lg font-bold text-[#20282f]">
                {selectedId ? 'Editar equipo' : 'Nuevo equipo'}
              </h2>
              <button type="button" onClick={limpiar} className="bcbm-btn bcbm-btn-ghost text-xs">
                + Nuevo
              </button>
            </div>
            <p className="mt-2.5 text-xs text-[#697580]">
              Aquí se administra la existencia total de cada recurso. La asignación parcial a
              unidades se realiza en <strong>Unidades y dotación</strong>.
            </p>

            <form onSubmit={guardar} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="eq-nom" className="bcbm-label">
                  Nombre del equipo *
                </label>
                <input
                  id="eq-nom"
                  type="text"
                  maxLength={100}
                  className="bcbm-input"
                  placeholder="Ej. Manguera 2.5 pulgadas"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="eq-cat" className="bcbm-label">
                  Categoría *
                </label>
                <select
                  id="eq-cat"
                  className="bcbm-input"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  required
                >
                  <option value="">Seleccionar categoría…</option>
                  {categoriasOpciones.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="eq-cant" className="bcbm-label">
                    Existencia total *
                  </label>
                  <input
                    id="eq-cant"
                    type="number"
                    min={0}
                    className="bcbm-input"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="eq-est" className="bcbm-label">
                    Estado *
                  </label>
                  <select
                    id="eq-est"
                    className="bcbm-input"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value as EstadoEquipo)}
                  >
                    <option value="OPERATIVO">Operativo</option>
                    <option value="EN_REPARACION">En reparación</option>
                    <option value="BAJA">De baja</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-[#e7ebee] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="bcbm-btn bcbm-btn-primary w-full"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar cambios</span>
                </button>
                <p className="mt-2 text-[11px] text-[#73808a]">
                  Para pasar un recurso a En reparación o De baja, retira primero sus piezas
                  asignadas en Unidades y dotación.
                </p>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

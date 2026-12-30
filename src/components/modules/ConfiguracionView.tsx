'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellRing, Loader2, RefreshCw, Shield, Tags, Flame, Truck } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { GRUPO_CATALOGO_META, nombreTipoServicio } from '@/lib/domain/constants';
import type {
  GrupoCatalogo,
  OpcionCatalogoRow,
  TipoEmergenciaRow,
  UnidadRow,
} from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { NotificacionesConfigPanel } from './NotificacionesConfigPanel';
import { UnidadesView } from './UnidadesView';

type TabKey = 'catalogos' | 'operadores' | 'emergencias' | 'unidades' | 'notificaciones';

interface OperadorItem {
  id: number;
  numero_carnet?: string | null;
  nombre: string;
  apellido: string;
  rango: string;
  compania?: string | null;
  estado: string;
  operador_todas: boolean;
  unidades_autorizadas: number[];
}

export function ConfiguracionView() {
  const [tab, setTab] = useState<TabKey>('catalogos');
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Tab 1: Catálogos
  const [grupo, setGrupo] = useState<GrupoCatalogo>('RANGO');
  const [opciones, setOpciones] = useState<OpcionCatalogoRow[]>([]);
  const [catLoading, setCatLoading] = useState(false);
  const [catSel, setCatSel] = useState<OpcionCatalogoRow | null>(null);
  const [catNombre, setCatNombre] = useState('');
  const [catActivo, setCatActivo] = useState(true);
  const [catSaving, setCatSaving] = useState(false);

  // Tab 2: Operadores
  const [operadores, setOperadores] = useState<OperadorItem[]>([]);
  const [unidadesOp, setUnidadesOp] = useState<UnidadRow[]>([]);
  const [opLoading, setOpLoading] = useState(false);
  const [opSelId, setOpSelId] = useState('');
  const [opTodas, setOpTodas] = useState(false);
  const [opUnidades, setOpUnidades] = useState<number[]>([]);
  const [opSaving, setOpSaving] = useState(false);

  // Tab 3: Tipos de emergencia
  const [tiposEm, setTiposEm] = useState<TipoEmergenciaRow[]>([]);
  const [emLoading, setEmLoading] = useState(false);
  const [emSel, setEmSel] = useState<TipoEmergenciaRow | null>(null);
  const [emNombre, setEmNombre] = useState('');
  const [emSaving, setEmSaving] = useState(false);

  const cargarCatalogos = useCallback(async (g: GrupoCatalogo) => {
    setCatLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ opciones: OpcionCatalogoRow[] }>(
        `/api/configuracion/catalogos?grupo=${g}`,
      );
      setOpciones(res.opciones);
      setCatSel(null);
      setCatNombre('');
      setCatActivo(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el catálogo.');
    } finally {
      setCatLoading(false);
    }
  }, []);

  const cargarOperadores = useCallback(async () => {
    setOpLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ operadores: OperadorItem[]; unidades: UnidadRow[] }>(
        '/api/configuracion/operadores',
      );
      setOperadores(res.operadores);
      setUnidadesOp(res.unidades);
      if (opSelId) {
        const found = res.operadores.find((o) => String(o.id) === opSelId);
        if (found) {
          setOpTodas(found.operador_todas);
          setOpUnidades(found.unidades_autorizadas);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar los operadores.');
    } finally {
      setOpLoading(false);
    }
  }, [opSelId]);

  const cargarTiposEmergencia = useCallback(async () => {
    setEmLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ tipos: TipoEmergenciaRow[] }>('/api/emergencias/tipos');
      setTiposEm(res.tipos);
      setEmSel(null);
      setEmNombre('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar los tipos.');
    } finally {
      setEmLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'catalogos') void cargarCatalogos(grupo);
    if (tab === 'operadores') void cargarOperadores();
    if (tab === 'emergencias') void cargarTiposEmergencia();
  }, [tab, grupo, cargarCatalogos, cargarOperadores, cargarTiposEmergencia]);

  async function guardarCatalogo(e: React.FormEvent) {
    e.preventDefault();
    if (catSaving) return;
    setCatSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/configuracion/catalogos', {
        method: 'POST',
        body: JSON.stringify({
          id: catSel?.id ?? null,
          version: catSel?.version ?? 0,
          grupo,
          nombre: catNombre,
          activo: catActivo,
        }),
      });
      setOkMsg(res.mensaje);
      await cargarCatalogos(grupo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la opción.');
    } finally {
      setCatSaving(false);
    }
  }

  async function guardarOperador(e: React.FormEvent) {
    e.preventDefault();
    if (!opSelId || opSaving) return;
    setOpSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/configuracion/operadores', {
        method: 'POST',
        body: JSON.stringify({
          bombero_id: Number(opSelId),
          todas: opTodas,
          unidades: opTodas ? [] : opUnidades,
        }),
      });
      setOkMsg(res.mensaje);
      await cargarOperadores();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar las autorizaciones.');
    } finally {
      setOpSaving(false);
    }
  }

  async function guardarTipoEmergencia(e: React.FormEvent) {
    e.preventDefault();
    if (emSaving) return;
    setEmSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/emergencias/tipos', {
        method: 'POST',
        body: JSON.stringify({
          id: emSel?.id ?? null,
          version: emSel?.version ?? 0,
          nombre: emNombre,
        }),
      });
      setOkMsg(res.mensaje);
      await cargarTiposEmergencia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el tipo de emergencia.');
    } finally {
      setEmSaving(false);
    }
  }

  async function eliminarTipoEmergencia() {
    if (!emSel || emSaving) return;
    if (!window.confirm(`¿Eliminar el tipo sin uso "${emSel.nombre}"?`)) return;
    setEmSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        `/api/emergencias/tipos?id=${emSel.id}&version=${emSel.version}`,
        { method: 'DELETE' },
      );
      setOkMsg(res.mensaje);
      await cargarTiposEmergencia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el tipo.');
    } finally {
      setEmSaving(false);
    }
  }

  const tabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'catalogos', label: 'Catálogos', icon: Tags },
    { key: 'operadores', label: 'Operadores', icon: Shield },
    { key: 'emergencias', label: 'Tipos de emergencia', icon: Flame },
    { key: 'unidades', label: 'Unidades', icon: Truck },
    { key: 'notificaciones', label: 'Notificaciones', icon: BellRing },
  ];

  return (
    <div className="space-y-4">
      <div>
        <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">ADMINISTRACIÓN</div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
          Configuración general
        </h1>
        <p className="text-xs sm:text-sm text-[#697580]">
          Administra los catálogos institucionales, autorizaciones de operadores, tipos de emergencia
          y flota.
        </p>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#e0e5e9] pb-2">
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
                setOkMsg(null);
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
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Tab 1: Catálogos */}
      {tab === 'catalogos' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.3fr_1fr]">
          <div className="bcbm-card p-4 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full sm:flex-1 min-w-0 sm:min-w-[220px]">
                <label htmlFor="cfg-grupo" className="bcbm-label">
                  Grupo de catálogo
                </label>
                <select
                  id="cfg-grupo"
                  className="bcbm-input"
                  value={grupo}
                  onChange={(e) => setGrupo(e.target.value as GrupoCatalogo)}
                >
                  {(Object.keys(GRUPO_CATALOGO_META) as GrupoCatalogo[]).map((g) => (
                    <option key={g} value={g}>
                      {GRUPO_CATALOGO_META[g].etiqueta}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => cargarCatalogos(grupo)}
                disabled={catLoading}
                className="bcbm-btn bcbm-btn-secondary"
              >
                <RefreshCw className={`h-4 w-4 ${catLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    {grupo === 'TIPO_SERVICIO' && <th>Etiqueta visible</th>}
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {catLoading ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                      </td>
                    </tr>
                  ) : opciones.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-xs text-[#697580]">
                        No hay opciones en este catálogo. Crea la primera a la derecha.
                      </td>
                    </tr>
                  ) : (
                    opciones.map((op) => (
                      <tr
                        key={op.id}
                        onClick={() => {
                          setCatSel(op);
                          setCatNombre(op.nombre);
                          setCatActivo(op.activo);
                        }}
                        className={`cursor-pointer ${catSel?.id === op.id ? 'bcbm-row-selected' : ''}`}
                      >
                        <td className="font-semibold">{op.nombre}</td>
                        {grupo === 'TIPO_SERVICIO' && <td>{nombreTipoServicio(op.nombre)}</td>}
                        <td>
                          <Badge label={op.activo ? 'Activo' : 'Inactivo'} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bcbm-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#e7ebee] pb-3">
              <h2 className="font-display text-lg font-bold text-[#20282f]">
                {catSel ? 'Editar opción' : 'Nueva opción'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setCatSel(null);
                  setCatNombre('');
                  setCatActivo(true);
                }}
                className="bcbm-btn bcbm-btn-ghost text-xs"
              >
                + Nueva opción
              </button>
            </div>
            <p className="text-xs text-[#697580]">
              Desactivar una opción la oculta en los formularios nuevos pero conserva intactos todos
              los registros históricos que la referencian.
            </p>
            <form onSubmit={guardarCatalogo} className="space-y-4">
              <div>
                <label htmlFor="cat-nom" className="bcbm-label">
                  Nombre (máx. {GRUPO_CATALOGO_META[grupo].limite} caracteres) *
                </label>
                <input
                  id="cat-nom"
                  type="text"
                  maxLength={GRUPO_CATALOGO_META[grupo].limite}
                  className="bcbm-input"
                  value={catNombre}
                  onChange={(e) => setCatNombre(e.target.value)}
                  required
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#20282f]">
                <input
                  type="checkbox"
                  checked={catActivo}
                  onChange={(e) => setCatActivo(e.target.checked)}
                  className="h-4 w-4 accent-[#b8242c]"
                />
                <span>Disponible en los formularios</span>
              </label>
              <button
                type="submit"
                disabled={catSaving}
                className="bcbm-btn bcbm-btn-primary w-full"
              >
                {catSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Guardar opción</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 2: Operadores */}
      {tab === 'operadores' && (
        <div className="bcbm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#20282f]">
                Autorizaciones de operadores por unidad
              </h2>
              <p className="text-xs text-[#697580]">
                Define qué personas pueden operar todas las unidades o únicamente unidades
                específicas. Sin autorización, la persona puede seguir participando como tripulante.
              </p>
            </div>
            <button
              type="button"
              onClick={cargarOperadores}
              disabled={opLoading}
              className="bcbm-btn bcbm-btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${opLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          <form onSubmit={guardarOperador} className="space-y-4">
            <div className="max-w-xl">
              <label htmlFor="op-persona" className="bcbm-label">
                Seleccionar personal *
              </label>
              <SearchableSelect
                id="op-persona"
                value={opSelId}
                required
                clearable={false}
                enableGroupFilter
                placeholder="Buscar personal por carnet, nombre, rango o compañía…"
                searchPlaceholder="Nombre, apellido, carnet, rango o compañía…"
                onChange={(v) => {
                  setOpSelId(v);
                  const found = operadores.find((o) => String(o.id) === v);
                  setOpTodas(found?.operador_todas ?? false);
                  setOpUnidades(found?.unidades_autorizadas ?? []);
                }}
                options={operadores.map((o) => ({
                  value: String(o.id),
                  badge: o.numero_carnet ? `#${o.numero_carnet}` : undefined,
                  label: `${o.nombre} ${o.apellido}`,
                  sublabel: [o.rango, o.compania].filter(Boolean).join(' · '),
                  group: o.compania ?? null,
                  tag: o.operador_todas
                    ? { text: 'Todas las unidades', tone: 'ok' }
                    : o.unidades_autorizadas.length > 0
                      ? { text: `${o.unidades_autorizadas.length} unidad(es)`, tone: 'warning' }
                      : { text: 'Sin autorización', tone: 'neutral' },
                  searchText: `${o.numero_carnet ?? ''} ${o.rango} ${o.compania ?? ''} ${o.operador_todas ? 'todas' : ''}`,
                }))}
              />
            </div>

            {opSelId && (
              <>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e0e5e9] bg-[#f8f9fb] p-3 text-sm font-semibold text-[#20282f]">
                  <input
                    type="checkbox"
                    checked={opTodas}
                    onChange={(e) => setOpTodas(e.target.checked)}
                    className="h-4 w-4 accent-[#b8242c]"
                  />
                  <span>
                    Puede operar todas las unidades, incluidas las que se registren en el futuro
                  </span>
                </label>

                <div className={opTodas ? 'opacity-50' : ''}>
                  <div className="bcbm-label">
                    O autoriza unidades específicas ({opUnidades.length} seleccionadas)
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {unidadesOp.map((u) => {
                      const checked = opUnidades.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-[#dce2e8] bg-white px-3 py-2 text-xs hover:bg-[#f5f7fa]"
                        >
                          <input
                            type="checkbox"
                            disabled={opTodas}
                            checked={checked}
                            className="h-4 w-4 accent-[#b8242c]"
                            onChange={(e) =>
                              setOpUnidades((prev) =>
                                e.target.checked
                                  ? [...prev, u.id]
                                  : prev.filter((x) => x !== u.id),
                              )
                            }
                          />
                          <span className="font-bold text-[#20282f]">{u.codigo}</span>
                          <span className="text-[#697580] truncate">{u.tipo}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={opSaving}
                    className="bcbm-btn bcbm-btn-primary"
                  >
                    {opSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Guardar autorizaciones</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpTodas(false);
                      setOpUnidades([]);
                    }}
                    className="bcbm-btn bcbm-btn-secondary"
                  >
                    Quitar toda autorización
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Tab 3: Tipos de emergencia */}
      {tab === 'emergencias' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.3fr_1fr]">
          <div className="bcbm-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20282f]">Tipos de emergencia</h2>
              <button
                type="button"
                onClick={cargarTiposEmergencia}
                disabled={emLoading}
                className="bcbm-btn bcbm-btn-secondary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${emLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
            <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
              <table className="bcbm-table">
                <thead>
                  <tr>
                    <th>Nombre del tipo</th>
                  </tr>
                </thead>
                <tbody>
                  {tiposEm.length === 0 ? (
                    <tr>
                      <td className="py-8 text-center text-xs text-[#697580]">
                        No hay tipos de emergencia registrados.
                      </td>
                    </tr>
                  ) : (
                    tiposEm.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => {
                          setEmSel(t);
                          setEmNombre(t.nombre);
                        }}
                        className={`cursor-pointer ${emSel?.id === t.id ? 'bcbm-row-selected' : ''}`}
                      >
                        <td className="font-semibold">{t.nombre}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bcbm-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#e7ebee] pb-3">
              <h2 className="font-display text-lg font-bold text-[#20282f]">
                {emSel ? 'Editar tipo' : 'Nuevo tipo'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEmSel(null);
                  setEmNombre('');
                }}
                className="bcbm-btn bcbm-btn-ghost text-xs"
              >
                + Nuevo tipo
              </button>
            </div>
            <form onSubmit={guardarTipoEmergencia} className="space-y-4">
              <div>
                <label htmlFor="cfg-em-nom" className="bcbm-label">
                  Nombre (máx. 60 caracteres) *
                </label>
                <input
                  id="cfg-em-nom"
                  type="text"
                  maxLength={60}
                  className="bcbm-input"
                  value={emNombre}
                  onChange={(e) => setEmNombre(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={emSaving}
                className="bcbm-btn bcbm-btn-primary w-full"
              >
                Guardar tipo
              </button>
              {emSel && (
                <button
                  type="button"
                  disabled={emSaving}
                  onClick={eliminarTipoEmergencia}
                  className="bcbm-btn bcbm-btn-danger w-full"
                >
                  Eliminar tipo sin uso
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Tab 4: Unidades embebido */}
      {tab === 'unidades' && <UnidadesView embebida />}

      {/* Tab 5: Notificaciones operativas (Telegram / WhatsApp) */}
      {tab === 'notificaciones' && <NotificacionesConfigPanel />}
    </div>
  );
}

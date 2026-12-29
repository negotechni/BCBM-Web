'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search, UserCheck, UserMinus } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_BOMBERO_LABELS, normalizarBusqueda } from '@/lib/domain/constants';
import { hoyManagua } from '@/lib/domain/datetime';
import type { BomberoRow, Rol } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

export function PersonalView() {
  const [rol, setRol] = useState<Rol>('BOMBERO');
  const [bomberos, setBomberos] = useState<BomberoRow[]>([]);
  const [rangos, setRangos] = useState<string[]>([]);
  const [companias, setCompanias] = useState<string[]>([]);

  const [buscar, setBuscar] = useState('');
  const [filtroCia, setFiltroCia] = useState('');
  const [filtroEsc, setFiltroEsc] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Form
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [numeroCarnet, setNumeroCarnet] = useState('');
  const [cedula, setCedula] = useState('');
  const [rango, setRango] = useState('');
  const [compania, setCompania] = useState('');
  const [escuadra, setEscuadra] = useState('');
  const [telefono, setTelefono] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState(hoyManagua());

  const esAdmin = rol === 'ADMIN';

  const cargar = useCallback(async (mantenerId?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        rol: Rol;
        bomberos: BomberoRow[];
        rangos: string[];
        companias: string[];
      }>('/api/personal');
      setRol(res.rol);
      setBomberos(res.bomberos);
      setRangos(res.rangos);
      setCompanias(res.companias);

      const targetId = mantenerId !== undefined ? mantenerId : selectedId;
      const found = targetId ? res.bomberos.find((b) => b.id === targetId) : res.bomberos[0];
      if (found) {
        cargarEnFormulario(found);
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el personal.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void cargar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cargarEnFormulario(b: BomberoRow) {
    setSelectedId(b.id);
    setNombre(b.nombre);
    setApellido(b.apellido);
    setNumeroCarnet(b.numero_carnet ?? '');
    setCedula(b.cedula ?? '');
    setRango(b.rango);
    setCompania(b.compania ?? '');
    setEscuadra(b.escuadra ?? '');
    setTelefono(b.telefono ?? '');
    setFechaIngreso(b.fecha_ingreso);
    setError(null);
  }

  function limpiar() {
    setSelectedId(null);
    setNombre('');
    setApellido('');
    setNumeroCarnet('');
    setCedula('');
    setRango(rangos[0] ?? '');
    setCompania('');
    setEscuadra('');
    setTelefono('');
    setFechaIngreso(hoyManagua());
    setError(null);
  }

  const companiasFiltro = useMemo(() => {
    const set = new Set(companias);
    for (const b of bomberos) if (b.compania) set.add(b.compania);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [bomberos, companias]);

  const filtrados = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    return bomberos.filter((b) => {
      if (filtroCia && b.compania !== filtroCia) return false;
      if (filtroEsc && b.escuadra !== filtroEsc) return false;
      if (!q) return true;
      const txt = `${b.numero_carnet ?? ''} ${b.nombre} ${b.apellido} ${b.cedula ?? ''} ${b.rango} ${ESTADO_BOMBERO_LABELS[b.estado]} ${b.compania ?? ''} ${b.escuadra ?? ''}`;
      return normalizarBusqueda(txt).includes(q);
    });
  }, [bomberos, buscar, filtroCia, filtroEsc]);

  const seleccionado = useMemo(
    () => bomberos.find((b) => b.id === selectedId) ?? null,
    [bomberos, selectedId],
  );

  const rangosOpciones = useMemo(() => {
    const set = new Set(rangos);
    if (rango && !set.has(rango)) set.add(rango);
    return Array.from(set);
  }, [rango, rangos]);

  const companiasOpciones = useMemo(() => {
    const set = new Set(companias);
    if (compania && !set.has(compania)) set.add(compania);
    return Array.from(set);
  }, [compania, companias]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!esAdmin || saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/personal', {
        method: 'POST',
        body: JSON.stringify({
          id: selectedId,
          nombre,
          apellido,
          numero_carnet: numeroCarnet || null,
          cedula: cedula || null,
          rango,
          telefono: telefono || null,
          fecha_ingreso: fechaIngreso,
          compania: compania || null,
          escuadra: escuadra || null,
        }),
      });
      setOkMsg(res.mensaje);
      await cargar(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la ficha.');
    } finally {
      setSaving(false);
    }
  }

  async function cambiarBaja(baja: boolean) {
    if (!esAdmin || !seleccionado || saving) return;
    const msg = baja
      ? `¿Dar de baja a ${seleccionado.nombre} ${seleccionado.apellido} y desactivar su cuenta? Se conservará todo su historial.`
      : `¿Reactivar a ${seleccionado.nombre} ${seleccionado.apellido}? Su cuenta de acceso se reactiva por separado en Usuarios.`;
    if (!window.confirm(msg)) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(`/api/personal/${seleccionado.id}/baja`, {
        method: 'POST',
        body: JSON.stringify({ baja }),
      });
      setOkMsg(res.mensaje);
      await cargar(seleccionado.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado del bombero.');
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
            {rol === 'BOMBERO' || rol === 'JEFE_UNIDAD' ? 'Mi ficha' : 'Personal'}
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Fichas del personal, rangos, compañías, escuadras A/B y disponibilidad operativa en vivo.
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

      <div className={`grid grid-cols-1 gap-5 ${esAdmin ? 'xl:grid-cols-[1.35fr_1fr]' : ''}`}>
        {/* Listado */}
        <div className="bcbm-card flex flex-col p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8"
                placeholder="Buscar por carnet, nombre, cédula, rango, compañía o escuadra…"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
            </div>
            {rol !== 'BOMBERO' && rol !== 'JEFE_UNIDAD' && (
              <>
                <select
                  aria-label="Filtrar por compañía"
                  className="bcbm-input w-full sm:w-44"
                  value={filtroCia}
                  onChange={(e) => setFiltroCia(e.target.value)}
                >
                  <option value="">Todas las compañías</option>
                  {companiasFiltro.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filtrar por escuadra"
                  className="bcbm-input w-full sm:w-36"
                  value={filtroEsc}
                  onChange={(e) => setFiltroEsc(e.target.value)}
                >
                  <option value="">Escuadras A/B</option>
                  <option value="A">Escuadra A</option>
                  <option value="B">Escuadra B</option>
                </select>
              </>
            )}
            <span className="text-xs font-medium text-[#697580]">
              {filtrados.length === 1 ? '1 registro' : `${filtrados.length} registros`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Carnet</th>
                  <th>Nombre completo</th>
                  <th>Rango</th>
                  <th>Compañía</th>
                  <th>Disponibilidad</th>
                  <th>Escuadra</th>
                  <th>Cédula</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#697580]">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    </td>
                  </tr>
                ) : filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-[#697580]">
                      No hay registros para mostrar.
                    </td>
                  </tr>
                ) : (
                  filtrados.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => cargarEnFormulario(b)}
                      className={`cursor-pointer ${b.id === selectedId ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="font-mono font-bold text-[#651a21] whitespace-nowrap">
                        {b.numero_carnet ? `#${b.numero_carnet}` : '—'}
                      </td>
                      <td className="font-semibold whitespace-nowrap">
                        {b.nombre} {b.apellido}
                      </td>
                      <td className="whitespace-nowrap">{b.rango}</td>
                      <td className="whitespace-nowrap">{b.compania || '—'}</td>
                      <td>
                        <Badge label={ESTADO_BOMBERO_LABELS[b.estado]} />
                      </td>
                      <td className="font-semibold">{b.escuadra || '—'}</td>
                      <td className="whitespace-nowrap text-[#546470]">{b.cedula || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#73808a]">
            Los estados En emergencia y En servicio se actualizan automáticamente desde Despacho y
            Otros servicios.
          </p>
        </div>

        {/* Ficha editable (ADMIN) */}
        {esAdmin && (
          <div className="bcbm-card flex flex-col p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#e7ebee] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#20282f]">
                  {seleccionado ? 'Editar bombero' : 'Nuevo bombero'}
                </h2>
                {seleccionado && <Badge label={ESTADO_BOMBERO_LABELS[seleccionado.estado]} />}
              </div>
              <button type="button" onClick={limpiar} className="bcbm-btn bcbm-btn-ghost text-xs">
                + Nuevo
              </button>
            </div>

            {seleccionado &&
              (seleccionado.estado === 'EN_EMERGENCIA' || seleccionado.estado === 'EN_SERVICIO') && (
                <div className="mt-3 rounded-md bg-[#fce5e7] px-3 py-2 text-xs text-[#b12c38]">
                  Disponibilidad modificada por una salida activa (
                  <strong>{ESTADO_BOMBERO_LABELS[seleccionado.estado]}</strong>). Registra su retorno
                  para volver a Disponible.
                </div>
              )}

            <form onSubmit={guardar} className="mt-4 space-y-4">
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6232a]">
                  Datos personales
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-nom" className="bcbm-label">
                      Nombre *
                    </label>
                    <input
                      id="p-nom"
                      type="text"
                      maxLength={100}
                      className="bcbm-input"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="p-ape" className="bcbm-label">
                      Apellido *
                    </label>
                    <input
                      id="p-ape"
                      type="text"
                      maxLength={100}
                      className="bcbm-input"
                      value={apellido}
                      onChange={(e) => setApellido(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-carnet" className="bcbm-label">
                      N.º de carnet
                    </label>
                    <input
                      id="p-carnet"
                      type="text"
                      maxLength={20}
                      className="bcbm-input font-mono"
                      placeholder="Ej. 1040"
                      value={numeroCarnet}
                      onChange={(e) => setNumeroCarnet(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="p-ced" className="bcbm-label">
                      Cédula
                    </label>
                    <input
                      id="p-ced"
                      type="text"
                      maxLength={20}
                      className="bcbm-input"
                      placeholder="001-000000-0000A (opcional)"
                      value={cedula}
                      onChange={(e) => setCedula(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#e7ebee] pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6232a]">
                  Datos organizacionales
                </div>
                <div>
                  <label htmlFor="p-rango" className="bcbm-label">
                    Rango *
                  </label>
                  <select
                    id="p-rango"
                    className="bcbm-input"
                    value={rango}
                    onChange={(e) => setRango(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar rango…</option>
                    {rangosOpciones.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-cia" className="bcbm-label">
                      Compañía
                    </label>
                    <select
                      id="p-cia"
                      className="bcbm-input"
                      value={compania}
                      onChange={(e) => {
                        setCompania(e.target.value);
                        if (!e.target.value) setEscuadra('');
                      }}
                    >
                      <option value="">Sin compañía</option>
                      {companiasOpciones.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="p-esc" className="bcbm-label">
                      Escuadra
                    </label>
                    <select
                      id="p-esc"
                      className="bcbm-input"
                      value={escuadra}
                      disabled={!compania}
                      onChange={(e) => setEscuadra(e.target.value)}
                    >
                      <option value="">Sin escuadra</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#e7ebee] pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6232a]">
                  Contacto e ingreso
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-tel" className="bcbm-label">
                      Teléfono
                    </label>
                    <input
                      id="p-tel"
                      type="tel"
                      maxLength={20}
                      className="bcbm-input"
                      placeholder="Opcional"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="p-ing" className="bcbm-label">
                      Fecha de ingreso *
                    </label>
                    <input
                      id="p-ing"
                      type="date"
                      className="bcbm-input"
                      value={fechaIngreso}
                      max={hoyManagua()}
                      onChange={(e) => setFechaIngreso(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-[#e7ebee] pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="bcbm-btn bcbm-btn-primary w-full"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Guardar cambios</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!seleccionado || seleccionado.estado !== 'DISPONIBLE' || saving}
                    onClick={() => cambiarBaja(true)}
                    className="bcbm-btn bcbm-btn-danger text-xs"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    <span>Dar de baja</span>
                  </button>
                  <button
                    type="button"
                    disabled={!seleccionado || seleccionado.estado !== 'DE_BAJA' || saving}
                    onClick={() => cambiarBaja(false)}
                    className="bcbm-btn bcbm-btn-secondary text-xs"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Reactivar</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#73808a]">
                  Las bajas conservan el historial del bombero y desactivan su cuenta de usuario.
                  Las autorizaciones de operadores se gestionan en Configuración general.
                </p>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

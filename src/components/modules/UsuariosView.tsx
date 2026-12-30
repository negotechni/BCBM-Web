'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { ESTADO_BOMBERO_LABELS, normalizarBusqueda, ROL_LABELS } from '@/lib/domain/constants';
import type { BomberoRow, Rol, UsuarioRow } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

export function UsuariosView() {
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);
  const [bomberos, setBomberos] = useState<BomberoRow[]>([]);
  const [buscar, setBuscar] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rol, setRol] = useState<Rol>('BOMBERO');
  const [bomberoId, setBomberoId] = useState('');
  const [activo, setActivo] = useState(true);

  const cargar = useCallback(async (mantenerId?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ usuarios: UsuarioRow[]; bomberos: BomberoRow[] }>('/api/usuarios');
      setUsuarios(res.usuarios);
      setBomberos(res.bomberos);
      const targetId = mantenerId !== undefined ? mantenerId : selectedId;
      const found = targetId ? res.usuarios.find((u) => u.id === targetId) : null;
      if (found) seleccionar(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar los usuarios.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void cargar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function seleccionar(u: UsuarioRow) {
    setSelectedId(u.id);
    setUsername(u.username);
    setEmail(u.email ?? '');
    setPassword('');
    setRol(u.rol);
    setBomberoId(u.bombero_id ? String(u.bombero_id) : '');
    setActivo(u.activo);
    setError(null);
  }

  function limpiar() {
    setSelectedId(null);
    setUsername('');
    setEmail('');
    setPassword('');
    setRol('BOMBERO');
    setBomberoId('');
    setActivo(true);
    setError(null);
  }

  const filtrados = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    if (!q) return usuarios;
    return usuarios.filter((u) => {
      const b = u.bombero ? `${u.bombero.nombre} ${u.bombero.apellido}` : 'Sin vínculo';
      return normalizarBusqueda(`${u.username} ${ROL_LABELS[u.rol]} ${b} ${u.activo ? 'Activa' : 'Inactiva'}`).includes(q);
    });
  }, [buscar, usuarios]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ id: number; mensaje: string }>('/api/usuarios', {
        method: 'POST',
        body: JSON.stringify({
          id: selectedId,
          username,
          email: email.trim() || null,
          password: password || undefined,
          rol,
          bombero_id: bomberoId ? Number(bomberoId) : null,
          activo,
        }),
      });
      setOkMsg(res.mensaje);
      setPassword('');
      await cargar(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cuenta.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">ADMINISTRACIÓN</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Usuarios y acceso
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Administra las cuentas vinculadas a Supabase Auth, sus roles y el enlace con el personal.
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="bcbm-card flex flex-col p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
              <input
                type="search"
                className="bcbm-input pl-8"
                placeholder="Buscar usuario, rol o bombero asociado…"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
            </div>
            <span className="text-xs font-medium text-[#697580]">
              {filtrados.length === 1 ? '1 cuenta' : `${filtrados.length} cuentas`}
            </span>
          </div>

          <div className="overflow-x-auto rounded-md border border-[#e7ecef]">
            <table className="bcbm-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Bombero asociado</th>
                  <th>Acceso</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#697580]">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
                    </td>
                  </tr>
                ) : filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-[#697580]">
                      No hay cuentas registradas.
                    </td>
                  </tr>
                ) : (
                  filtrados.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => seleccionar(u)}
                      className={`cursor-pointer ${u.id === selectedId ? 'bcbm-row-selected' : ''}`}
                    >
                      <td className="font-bold">{u.username}</td>
                      <td>
                        <Badge label={ROL_LABELS[u.rol]} tone="neutral" />
                      </td>
                      <td>
                        {u.bombero ? `${u.bombero.nombre} ${u.bombero.apellido}` : 'Sin vínculo'}
                      </td>
                      <td>
                        <Badge label={u.activo ? 'Activa' : 'Inactiva'} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bcbm-card p-5">
          <div className="flex items-center justify-between border-b border-[#e7ebee] pb-3">
            <h2 className="font-display text-lg font-bold text-[#20282f]">
              {selectedId ? 'Editar usuario' : 'Nuevo usuario'}
            </h2>
            <button type="button" onClick={limpiar} className="bcbm-btn bcbm-btn-ghost text-xs">
              + Nuevo
            </button>
          </div>
          <p className="mt-2.5 text-xs text-[#697580]">
            Los roles <strong>Bombero</strong> y <strong>Jefe de unidad</strong> requieren una ficha
            de personal asociada. No puedes desactivar tu propia cuenta ni quitarte el rol
            Administrador.
          </p>

          <form onSubmit={guardar} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="u-user" className="bcbm-label">
                Usuario *
              </label>
              <input
                id="u-user"
                type="text"
                maxLength={50}
                className="bcbm-input"
                placeholder="Nombre de acceso (ej. despachador1)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="u-email" className="bcbm-label">
                Correo electrónico (opcional)
              </label>
              <input
                id="u-email"
                type="email"
                maxLength={120}
                className="bcbm-input"
                placeholder="Si se deja vacío, se usa usuario@bcbm.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="u-pass" className="bcbm-label">
                Contraseña {selectedId ? '(dejar vacío para conservarla)' : '*'}
              </label>
              <input
                id="u-pass"
                type="password"
                className="bcbm-input"
                placeholder="Mínimo 8 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!selectedId}
              />
            </div>

            <div>
              <label htmlFor="u-rol" className="bcbm-label">
                Rol *
              </label>
              <select
                id="u-rol"
                className="bcbm-input"
                value={rol}
                onChange={(e) => setRol(e.target.value as Rol)}
              >
                <option value="ADMIN">Administrador</option>
                <option value="DESPACHADOR">Despachador</option>
                <option value="JEFE_UNIDAD">Jefe de unidad</option>
                <option value="BOMBERO">Bombero</option>
              </select>
            </div>

            <div>
              <label htmlFor="u-bomb" className="bcbm-label">
                Bombero asociado {rol === 'BOMBERO' || rol === 'JEFE_UNIDAD' ? '*' : '(opcional)'}
              </label>
              <SearchableSelect
                id="u-bomb"
                value={bomberoId}
                onChange={setBomberoId}
                required={rol === 'BOMBERO' || rol === 'JEFE_UNIDAD'}
                clearable={rol !== 'BOMBERO' && rol !== 'JEFE_UNIDAD'}
                enableGroupFilter
                placeholder="Sin vínculo (buscar por carnet, nombre, rango o compañía…)"
                searchPlaceholder="Nombre, apellido, carnet, rango o compañía…"
                options={bomberos.map((b) => ({
                  value: String(b.id),
                  badge: b.numero_carnet ? `#${b.numero_carnet}` : undefined,
                  label: `${b.nombre} ${b.apellido}`,
                  sublabel: [b.rango, b.compania].filter(Boolean).join(' · '),
                  group: b.compania ?? null,
                  tag: {
                    text: ESTADO_BOMBERO_LABELS[b.estado],
                    tone: b.estado === 'DISPONIBLE' ? 'ok' : b.estado === 'DE_BAJA' ? 'neutral' : 'warning',
                  },
                  searchText: `${b.numero_carnet ?? ''} ${b.cedula ?? ''} ${b.rango} ${b.compania ?? ''} ${ESTADO_BOMBERO_LABELS[b.estado]}`,
                }))}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm font-semibold text-[#20282f]">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="h-4 w-4 accent-[#b8242c]"
              />
              <span>Cuenta activa</span>
            </label>

            <div className="border-t border-[#e7ebee] pt-4">
              <button
                type="submit"
                disabled={saving}
                className="bcbm-btn bcbm-btn-primary w-full"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Guardar cambios</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

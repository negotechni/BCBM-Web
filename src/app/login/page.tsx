'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, ShieldPlus } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [setupOpen, setSetupOpen] = useState(false);
  const [requiereAdmin, setRequiereAdmin] = useState<boolean | null>(null);
  const [modalAdmin, setModalAdmin] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [adminPass2, setAdminPass2] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);

  useEffect(() => {
    fetch('/api/auth/primer-admin')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.requierePrimerAdmin === 'boolean') {
          setRequiereAdmin(d.requierePrimerAdmin);
          if (d.requierePrimerAdmin) setSetupOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!username.trim() || !password) {
      setError('Escribe tu usuario y contraseña para continuar.');
      return;
    }
    setError(null);
    setOkMsg(null);
    setLoading(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setPassword('');
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credenciales incorrectas o cuenta inactiva.');
    } finally {
      setLoading(false);
    }
  }

  async function crearPrimerAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (adminLoading) return;
    if (adminPass !== adminPass2) {
      setAdminError('Las contraseñas no coinciden.');
      return;
    }
    const bytes = new TextEncoder().encode(adminPass).length;
    if (adminPass.length < 8 || bytes > 72) {
      setAdminError('Usa al menos 8 caracteres y máximo 72 bytes UTF-8.');
      return;
    }
    setAdminError(null);
    setAdminLoading(true);
    try {
      const res = await apiFetch<{ mensaje: string; username: string }>('/api/auth/primer-admin', {
        method: 'POST',
        body: JSON.stringify({ password: adminPass, repetir: adminPass2 }),
      });
      setModalAdmin(false);
      setAdminPass('');
      setAdminPass2('');
      setUsername(res.username || 'admin');
      setRequiereAdmin(false);
      setSetupOpen(false);
      setOkMsg(res.mensaje);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'No se pudo crear el primer administrador.');
    } finally {
      setAdminLoading(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col lg:flex-row bg-white">
      {/* Panel institucional izquierdo (visible en escritorio) */}
      <section className="hidden lg:flex lg:w-[460px] xl:w-[520px] shrink-0 flex-col justify-between bg-[#751b24] px-11 py-10 text-white">
        <div className="text-[11px] font-bold tracking-[0.12em] text-[#edc773]">
          BENEMÉRITO CUERPO DE BOMBEROS
        </div>

        <div className="space-y-6">
          <div className="flex h-44 w-44 items-center justify-center rounded-2xl bg-white p-3 shadow-lg">
            <Image
              src="/images/logo-bcbm.png"
              alt="Escudo Benemérito Cuerpo de Bomberos de Managua"
              width={152}
              height={152}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          <div className="space-y-3">
            <div className="font-display text-2xl font-bold leading-tight text-white">
              Benemérito Cuerpo de Bomberos de Managua
            </div>
            <h1 className="font-display text-5xl font-bold leading-[1.05] text-white">
              Al servicio de
              <br />
              Managua.
            </h1>
            <div className="h-1 w-16 rounded bg-[#e3b447]" />
            <p className="text-sm leading-relaxed text-[#efd5d8]">
              Emergencias, despacho de unidades, personal, inventario y reportes operativos en una
              sola plataforma institucional.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold tracking-[0.14em] text-[#edc773]">
            HONOR · DISCIPLINA · ABNEGACIÓN
          </div>
          <div className="text-[11px] tracking-wider text-[#d1a5aa]">MANAGUA, NICARAGUA</div>
        </div>
      </section>

      {/* Formulario de acceso */}
      <section className="flex flex-1 items-center justify-center bg-[#fcfdfd] px-5 py-8 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-10">
        <div className="w-full max-w-[420px] space-y-6">
          {/* Cabecera compacta móvil/tablet */}
          <div className="flex flex-col items-center text-center lg:hidden">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#e0e5e9] bg-white p-2 shadow-sm">
              <Image
                src="/images/logo-bcbm.png"
                alt="Escudo BCBM"
                width={68}
                height={68}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <div className="mt-3 font-display text-lg font-bold text-[#751b24]">
              Benemérito Cuerpo de Bomberos de Managua
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold tracking-wider text-[#a6232a]">
              BCBM / ACCESO INSTITUCIONAL
            </div>
            <h2 className="font-display text-3xl font-bold text-[#20282f]">Bienvenido de nuevo</h2>
            <p className="text-sm text-[#697580]">Ingresa a tu espacio de trabajo.</p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-usuario" className="bcbm-label">
                Usuario o correo
              </label>
              <input
                id="login-usuario"
                type="text"
                autoComplete="username"
                className="bcbm-input py-3 text-base sm:text-sm"
                placeholder="Escribe tu usuario"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setError(null);
                }}
                disabled={loading}
                required
              />
            </div>

            <div>
              <label htmlFor="login-clave" className="bcbm-label">
                Contraseña
              </label>
              <input
                id="login-clave"
                type="password"
                autoComplete="current-password"
                className="bcbm-input py-3 text-base sm:text-sm"
                placeholder="Escribe tu contraseña"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                disabled={loading}
                required
              />
            </div>

            <FeedbackBanner tipo="error" mensaje={error} />
            <FeedbackBanner tipo="ok" mensaje={okMsg} />

            <button
              type="submit"
              disabled={loading}
              className="bcbm-btn bcbm-btn-primary w-full py-3 text-sm"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? 'Verificando acceso…' : 'Iniciar sesión'}</span>
            </button>

            <p className="text-xs text-[#697580]">
              Usa la cuenta asignada por tu administrador. Las cuentas desactivadas o personal dado
              de baja no tienen acceso.
            </p>
          </form>

          <div className="border-t border-[#e7ebee] pt-4">
            <button
              type="button"
              onClick={() => setSetupOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#697580] hover:text-[#20282f]"
            >
              <span>Configuración inicial</span>
              {setupOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {setupOpen && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-[#e2e7eb] bg-[#f8f9fb] p-3.5">
                <p className="text-xs text-[#546470]">
                  {requiereAdmin === false
                    ? 'Ya existe al menos una cuenta registrada en el sistema.'
                    : 'Solo disponible si todavía no existen usuarios en el sistema.'}
                </p>
                <button
                  type="button"
                  disabled={requiereAdmin === false}
                  onClick={() => {
                    setAdminError(null);
                    setModalAdmin(true);
                  }}
                  className="bcbm-btn bcbm-btn-secondary text-xs"
                >
                  <ShieldPlus className="h-3.5 w-3.5" />
                  <span>Crear primer administrador</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <Modal
        open={modalAdmin}
        onClose={() => !adminLoading && setModalAdmin(false)}
        title="Crear primer administrador"
        subtitle="La cuenta se llamará admin. Solo se puede crear si todavía no existen usuarios."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={adminLoading}
              onClick={() => setModalAdmin(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-primer-admin"
              className="bcbm-btn bcbm-btn-primary"
              disabled={adminLoading}
            >
              {adminLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Crear administrador</span>
            </button>
          </>
        }
      >
        <form id="form-primer-admin" onSubmit={crearPrimerAdmin} className="space-y-4">
          <div>
            <label htmlFor="pa-clave" className="bcbm-label">
              Contraseña *
            </label>
            <input
              id="pa-clave"
              type="password"
              className="bcbm-input"
              placeholder="Mínimo 8 caracteres"
              value={adminPass}
              onChange={(e) => setAdminPass(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="pa-repetir" className="bcbm-label">
              Repetir contraseña *
            </label>
            <input
              id="pa-repetir"
              type="password"
              className="bcbm-input"
              placeholder="Repite la contraseña"
              value={adminPass2}
              onChange={(e) => setAdminPass2(e.target.value)}
              required
            />
          </div>
          <FeedbackBanner tipo="error" mensaje={adminError} />
        </form>
      </Modal>
    </div>
  );
}

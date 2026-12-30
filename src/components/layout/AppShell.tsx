'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Flame,
  History,
  Home,
  LogOut,
  MapPin,
  Menu,
  Monitor,
  Navigation,
  Package,
  Radio,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ROL_LABELS } from '@/lib/domain/constants';
import type { Rol, SesionActiva } from '@/lib/domain/types';
import { useGpsTransmisor } from '@/lib/gps/GpsTransmisorContext';
import { CabinaRealtimeControls } from '@/components/layout/CabinaRealtimeBar';
import { NetworkStatusBanner, PwaInstallButton } from '@/components/layout/PwaOfflineManager';
import { Modal } from '@/components/ui/Modal';

interface NavItem {
  href: string;
  label: string;
  sectionTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Rol[];
}

interface NavGroup {
  title: string;
  roles: Rol[];
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'PRINCIPAL',
    roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'],
    items: [
      { href: '/', label: 'Inicio', sectionTitle: 'Inicio', icon: Home, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
      { href: '/mi-salida', label: 'Mi salida activa', sectionTitle: 'Mi salida activa (en escena)', icon: Radio, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
    ],
  },
  {
    title: 'OPERACIONES',
    roles: ['ADMIN', 'DESPACHADOR'],
    items: [
      { href: '/emergencias', label: 'Emergencias', sectionTitle: 'Emergencias del mes', icon: Flame, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/despacho', label: 'Despacho y movimientos', sectionTitle: 'Despacho y movimientos', icon: Radio, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/servicios', label: 'Otros servicios', sectionTitle: 'Otros servicios del mes', icon: ClipboardList, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/guardia', label: 'Guardia y turno', sectionTitle: 'Control de guardia y pase de lista', icon: ClipboardCheck, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/novedades', label: 'Novedades y relevos', sectionTitle: 'Libro de novedades y relevo de turno', icon: BookOpen, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/mapa', label: 'Mapa operativo', sectionTitle: 'Mapa operativo e hidrantes', icon: MapPin, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/pantalla', label: 'Pantalla de estación', sectionTitle: 'Pantalla de estación (TV)', icon: Monitor, roles: ['ADMIN', 'DESPACHADOR'] },
      { href: '/reportes', label: 'Reportes de cabina', sectionTitle: 'Reportes de cabina', icon: BarChart3, roles: ['ADMIN', 'DESPACHADOR'] },
    ],
  },
  {
    title: 'RECURSOS',
    roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'],
    items: [
      { href: '/unidades', label: 'Unidades y dotación', sectionTitle: 'Unidades y dotación', icon: Truck, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
      { href: '/rastreo', label: 'GPS de unidad', sectionTitle: 'Rastreo GPS en vivo', icon: Navigation, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
      { href: '/personal', label: 'Personal', sectionTitle: 'Personal', icon: Users, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
      { href: '/equipos', label: 'Equipos', sectionTitle: 'Inventario de equipos', icon: Package, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
      { href: '/mantenimiento', label: 'Mantenimiento', sectionTitle: 'Mantenimiento', icon: Wrench, roles: ['ADMIN', 'DESPACHADOR', 'JEFE_UNIDAD', 'BOMBERO'] },
    ],
  },
  {
    title: 'ADMINISTRACIÓN',
    roles: ['ADMIN'],
    items: [
      { href: '/usuarios', label: 'Usuarios', sectionTitle: 'Usuarios y acceso', icon: ShieldCheck, roles: ['ADMIN'] },
      { href: '/configuracion', label: 'Configuración', sectionTitle: 'Configuración general', icon: Settings, roles: ['ADMIN'] },
      { href: '/auditoria', label: 'Auditoría', sectionTitle: 'Auditoría inmutable del sistema', icon: History, roles: ['ADMIN'] },
    ],
  },
];

export function AppShell({
  sesion,
  fechaLarga,
  children,
}: {
  sesion: SesionActiva;
  fechaLarga: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const {
    transmitiendo: gpsTransmitiendo,
    iniciando: gpsIniciando,
    unidadActiva: gpsUnidadActiva,
    ultimaLectura: gpsUltimaLectura,
    detenerTransmision: detenerGps,
  } = useGpsTransmisor();

  // Cerrar drawer móvil automáticamente al navegar
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Bloquear scroll del fondo y cerrar con Escape cuando el drawer móvil está abierto
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const visibleGroups = NAV_GROUPS.filter((g) => g.roles.includes(sesion.rol)).map((g) => ({
    ...g,
    items: g.items
      .filter((i) => i.roles.includes(sesion.rol))
      .map((i) =>
        i.href === '/personal' && (sesion.rol === 'BOMBERO' || sesion.rol === 'JEFE_UNIDAD')
          ? { ...i, label: 'Mi ficha', sectionTitle: 'Mi ficha' }
          : i,
      ),
  }));

  const currentItem = visibleGroups
    .flatMap((g) => g.items)
    .find((i) => (i.href === '/' ? pathname === '/' : pathname.startsWith(i.href)));

  async function cerrarSesion() {
    setLoggingOut(true);
    try {
      await detenerGps(true);
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-[#651a21] text-[#f2dfe1]">
      <div className="flex flex-col items-center px-4 pb-4 pt-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white p-2 shadow-sm">
          <Image
            src="/images/logo-bcbm.png"
            alt="Escudo Benemérito Cuerpo de Bomberos de Managua"
            width={68}
            height={68}
            className="h-full w-full object-contain"
            priority
          />
        </div>
        <div className="mt-3 font-display text-lg font-bold tracking-wide text-white">BCBM SYSTEMS</div>
        <div className="text-xs text-[#e0bfc2]">Bomberos de Managua</div>
      </div>

      <div className="mx-4 h-px bg-[#843b40]" />

      <nav aria-label="Navegación principal" className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            <div className="px-3 pb-1.5 pt-2 text-[10px] font-bold tracking-wider text-[#d2a3a8]">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={`flex items-center gap-3 rounded-r-md px-3 py-2.5 text-[13px] transition-colors ${
                      active
                        ? 'border-l-[3px] border-[#e3b447] bg-[#8e333b] font-semibold text-white'
                        : 'border-l-[3px] border-transparent text-[#f2dfe1] hover:bg-[#7a2b32] hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#edc773]' : 'text-[#dcbec1]'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-[#843b40] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="rounded-md bg-[#59161c] px-3 py-2.5">
          <div className="text-[9px] font-bold tracking-wider text-[#d2a3a8]">SESIÓN ACTIVA</div>
          <div className="mt-0.5 truncate text-sm font-bold text-white">{sesion.username}</div>
          <div className="text-xs text-[#e0bfc2]">{ROL_LABELS[sesion.rol]}</div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-semibold text-[#f1d6d9] hover:bg-[#7a2b32] hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesión</span>
        </button>
        <div className="px-3 text-[10px] tracking-wider text-[#bd8e94]">MANAGUA · NICARAGUA</div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[100dvh] bg-[#f3f5f7]">
      {/* Sidebar escritorio */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${
          sidebarOpen ? 'w-64' : 'w-0 overflow-hidden'
        }`}
      >
        <div className="sticky top-0 h-[100dvh] w-64">{renderSidebarContent()}</div>
      </aside>

      {/* Drawer móvil / tablet */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex lg:hidden bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="relative h-[100dvh] w-72 max-w-[85vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-3 top-3 z-10 rounded-md bg-[#59161c] p-2 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <NetworkStatusBanner />
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-3 border-b border-[#e2e7eb] bg-white px-3 py-2.5 sm:px-6 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="bcbm-btn bcbm-btn-secondary shrink-0 px-2.5 py-1.5 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline text-xs">Menú</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden lg:inline-flex bcbm-btn bcbm-btn-secondary shrink-0 px-2.5 py-1.5 text-xs"
            >
              <Menu className="h-3.5 w-3.5" />
              <span>{sidebarOpen ? 'Ocultar menú' : 'Menú'}</span>
            </button>
            <span className="hidden sm:inline font-display text-sm font-bold text-[#a3242d] shrink-0">
              BCBM
            </span>
            <span className="hidden sm:inline text-[#89949e] shrink-0">/</span>
            <span className="truncate text-sm font-semibold sm:font-medium text-[#20282f] sm:text-[#465560]">
              {currentItem?.sectionTitle ?? 'Sistema de gestión'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {(gpsTransmitiendo || gpsIniciando) && gpsUnidadActiva && (
              <div className="inline-flex items-center overflow-hidden rounded-full border border-[#22a05e] bg-[#0f2f1f] text-white shadow-xs">
                <Link
                  href="/rastreo"
                  title="Transmisión GPS activa en segundo plano entre módulos. Haz clic para ver telemetría."
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold hover:bg-[#17462f]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#4ade80] animate-pulse" />
                  <span>
                    GPS {gpsUnidadActiva.codigo}
                  </span>
                  {gpsTransmitiendo && gpsUltimaLectura?.velocidadKmh !== null && gpsUltimaLectura?.velocidadKmh !== undefined && (
                    <span className="hidden sm:inline font-mono text-[10px] text-[#bbf7d0]">
                      · {gpsUltimaLectura.velocidadKmh} km/h
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => void detenerGps()}
                  title="Detener transmisión GPS"
                  aria-label={`Detener transmisión GPS de ${gpsUnidadActiva.codigo}`}
                  className="border-l border-white/15 px-1.5 py-1 text-[#fca5a5] hover:bg-[#7f1d1d] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
            {(sesion.rol === 'ADMIN' || sesion.rol === 'DESPACHADOR') && <CabinaRealtimeControls />}
            <PwaInstallButton />
            <div className="hidden xl:block text-xs text-[#697580] whitespace-nowrap">
              {fechaLarga} · America/Managua
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-3 sm:p-5 lg:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {children}
        </main>
      </div>

      <Modal
        open={confirmLogout}
        onClose={() => !loggingOut && setConfirmLogout(false)}
        title="Confirmar cierre de sesión"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-secondary"
              disabled={loggingOut}
              onClick={() => setConfirmLogout(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="bcbm-btn bcbm-btn-primary"
              disabled={loggingOut}
              onClick={cerrarSesion}
            >
              {loggingOut ? 'Cerrando…' : 'Cerrar sesión'}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#42505b]">
          ¿Deseas cerrar tu sesión actual como <strong>{sesion.username}</strong>? Los cambios sin
          guardar se descartarán.
        </p>
      </Modal>
    </div>
  );
}

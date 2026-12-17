'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CloudSun,
  Flame,
  Loader2,
  Package,
  RefreshCw,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/lib/api-client';
import {
  ESTADO_BOMBERO_LABELS,
  ESTADO_EMERGENCIA_LABELS,
  ESTADO_UNIDAD_LABELS,
} from '@/lib/domain/constants';
import { diaCorto, fechaCompletaManagua, formatearFecha, formatearFechaHora } from '@/lib/domain/datetime';
import type { EstadoEmergenciaDb, InicioResumen } from '@/lib/domain/types';
import { useCabinaRealtime } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

const PIE_COLORS = ['#b8242c', '#d7a735', '#4d8a68', '#607f9b'];

function tonoEmergenciaDashboard(estado: EstadoEmergenciaDb): 'ok' | 'warning' | 'danger' {
  if (estado === 'CERRADA') return 'ok';
  if (estado === 'REPORTADA') return 'warning';
  return 'danger';
}

export function InicioView({ inicial }: { inicial: InicioResumen }) {
  const [datos, setDatos] = useState<InicioResumen>(inicial);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fechaTexto, setFechaTexto] = useState(() => fechaCompletaManagua());

  const [clima, setClima] = useState('Consulta el estado del tiempo en Managua');
  const [climaNota, setClimaNota] = useState('Fuente: Open-Meteo · Consulta bajo demanda');
  const [cargandoClima, setCargandoClima] = useState(false);

  const actualizar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError(null);
    try {
      const fresh = await apiFetch<InicioResumen>('/api/inicio');
      setDatos(fresh);
      setFechaTexto(`Actualizado · ${fechaCompletaManagua()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el resumen.');
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useCabinaRealtime({
    tablas: ['emergencia', 'salida_unidad', 'unidad', 'bombero'],
    enabled: datos.institucional,
    onChange: () => {
      void actualizar(true);
    },
  });

  useEffect(() => {
    setFechaTexto(fechaCompletaManagua());
  }, []);

  async function actualizarClima() {
    if (cargandoClima) return;
    setCargandoClima(true);
    setClimaNota('Consultando Open-Meteo…');
    try {
      const res = await apiFetch<{ texto: string }>('/api/clima');
      setClima(res.texto);
      setClimaNota('Actualizado ahora · Fuente: Open-Meteo');
    } catch {
      setClimaNota('No se pudo actualizar el clima. Revisa la hora del último dato.');
    } finally {
      setCargandoClima(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
            CENTRO DE OPERACIONES
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Hola, {datos.username}
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">{fechaTexto}</p>
        </div>
        <button
          type="button"
          onClick={() => void actualizar()}
          disabled={cargando}
          className="bcbm-btn bcbm-btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />

      {/* Vista BOMBERO: ficha personal únicamente */}
      {!datos.institucional ? (
        <div className="space-y-5">
          <div className="rounded-xl border-l-[5px] border-[#ddb04a] bg-[#762029] p-6 sm:p-8 text-white shadow-sm">
            <div className="text-[11px] font-bold tracking-[0.14em] text-[#edc773]">MI FICHA</div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
              {datos.nombrePersonal}
            </h2>
            <p className="mt-1 text-sm text-[#efd5d8]">
              {[datos.rangoPersonal, datos.companiaPersonal, datos.escuadraPersonal ? `Escuadra ${datos.escuadraPersonal}` : null]
                .filter(Boolean)
                .join(' · ') || 'Personal institucional'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-[#e0bfc2]">Estado actual:</span>
              <span
                className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold ${
                  datos.estadoPersonal === 'DISPONIBLE'
                    ? 'bg-[#e8f5ed] text-[#286846]'
                    : 'bg-[#fff1df] text-[#8a5d16]'
                }`}
              >
                {datos.estadoPersonal ? ESTADO_BOMBERO_LABELS[datos.estadoPersonal] : 'Disponible'}
              </span>
            </div>
            <p className="mt-5 text-xs text-[#e0bfc2]">
              La información institucional y de cabina se mantiene reservada para los perfiles de
              administración y despacho.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <QuickCard title="Mi ficha" desc="Consulta tu rango, compañía, escuadra y disponibilidad." href="/personal" cta="Ver mi ficha" />
            <QuickCard title="Unidades y dotación" desc="Consulta el estado de las unidades y sus recursos." href="/unidades" cta="Ver unidades" />
            <QuickCard title="Equipos" desc="Revisa existencias y estado del inventario." href="/equipos" cta="Ver equipos" />
            <QuickCard title="Mantenimiento" desc="Consulta el historial de trabajos realizados." href="/mantenimiento" cta="Ver historial" />
          </div>
        </div>
      ) : (
        /* Vista Institucional: ADMIN y DESPACHADOR */
        <>
          <div className="rounded-xl border-l-[5px] border-[#e3b447] bg-[#7b2028] px-6 py-5 text-white shadow-sm">
            <div className="text-[10px] font-bold tracking-[0.14em] text-[#edc773]">
              BOMBEROS DE MANAGUA
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
              Preparados para responder.
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#efd5d8]">
              Monitorea emergencias, disponibilidad de unidades, personal y recursos en tiempo real.
            </p>
          </div>

          {/* 6 tarjetas KPI */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <MetricCard
              label="EMERGENCIAS ACTIVAS"
              value={datos.emergenciasActivas ?? 0}
              note="Pendientes y en proceso"
              icon={Flame}
              iconBg="bg-[#fff0f0] text-[#9f2630]"
            />
            <MetricCard
              label="REPORTADAS HOY"
              value={datos.emergenciasHoy ?? 0}
              note="Nuevas actas del día (Managua)"
              icon={Calendar}
              iconBg="bg-[#fff6df] text-[#a6791c]"
            />
            <MetricCard
              label="UNIDADES DISPONIBLES"
              value={datos.unidadesDisponibles ?? 0}
              note={`de ${datos.unidadesTotal ?? 0} registradas`}
              icon={Truck}
              iconBg="bg-[#eaf5ef] text-[#357352]"
            />
            <MetricCard
              label="PERSONAL DISPONIBLE"
              value={datos.personalDisponible ?? 0}
              note={`de ${datos.personalActivo ?? 0} activos`}
              icon={Users}
              iconBg="bg-[#edf3fa] text-[#496985]"
            />
            <MetricCard
              label="PIEZAS EN INVENTARIO"
              value={datos.piezasInventario ?? 0}
              note="Unidades físicas operativas y en reparación"
              icon={Package}
              iconBg="bg-[#edf3fa] text-[#496985]"
            />
            <MetricCard
              label="PIEZAS EN REPARACIÓN"
              value={datos.piezasReparacion ?? 0}
              note="Requieren seguimiento de mantenimiento"
              icon={Wrench}
              iconBg="bg-[#fff6df] text-[#a6791c]"
              warning
            />
          </div>

          {/* 2 gráficos */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="bcbm-card min-w-0 p-4 sm:p-5">
              <h3 className="font-display text-lg font-bold text-[#25313b]">Emergencias por día</h3>
              <p className="text-xs text-[#697580]">Actividad de los últimos siete días</p>
              <div className="mt-4 h-56 sm:h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={(datos.emergenciasSemana ?? []).map((d) => ({
                      dia: diaCorto(d.fecha),
                      cantidad: d.cantidad,
                    }))}
                    margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7ebee" />
                    <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#657582' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#657582' }} />
                    <Tooltip
                      formatter={(val: number) => [`${val} actas`, 'Emergencias']}
                      contentStyle={{ borderRadius: 8, borderColor: '#e0e5e9', fontSize: 12 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="cantidad"
                      stroke="#b8242c"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#ffffff', stroke: '#b8242c', strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bcbm-card min-w-0 p-4 sm:p-5">
              <h3 className="font-display text-lg font-bold text-[#25313b]">
                Disponibilidad de unidades
              </h3>
              <p className="text-xs text-[#697580]">Distribución según su estado actual</p>
              {(datos.estadoUnidades ?? []).length === 0 ? (
                <div className="flex h-56 sm:h-60 items-center justify-center text-sm text-[#697580]">
                  Aún no hay unidades registradas.
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                  <div className="h-52 sm:h-56 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={(datos.estadoUnidades ?? []).map((u) => ({
                            name: ESTADO_UNIDAD_LABELS[u.estado] ?? u.estado,
                            value: u.cantidad,
                          }))}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={80}
                          paddingAngle={2}
                        >
                          {(datos.estadoUnidades ?? []).map((entry, idx) => (
                            <Cell key={entry.estado} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#e0e5e9', fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5">
                    {(datos.estadoUnidades ?? []).map((u, idx) => (
                      <div key={u.estado} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          <span className="text-[#34414c]">{ESTADO_UNIDAD_LABELS[u.estado]}</span>
                        </div>
                        <span className="font-bold text-[#20282f]">{u.cantidad}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2 listas de actividad */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="bcbm-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#25313b]">
                    Emergencias recientes
                  </h3>
                  <p className="text-xs text-[#697580]">Últimas actas registradas</p>
                </div>
                <Link href="/emergencias" className="text-xs font-semibold text-[#af2029] hover:underline">
                  Ver todas →
                </Link>
              </div>
              <div className="mt-3 divide-y divide-[#edf0f3]">
                {(datos.recientes ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#697580]">
                    No hay emergencias registradas.
                  </p>
                ) : (
                  (datos.recientes ?? []).map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#20282f]">
                          {r.acta} · {r.tipo}
                        </div>
                        <div className="truncate text-xs text-[#697580]">
                          {r.direccion} · {formatearFechaHora(r.fecha, '—', false)}
                        </div>
                      </div>
                      <Badge
                        label={ESTADO_EMERGENCIA_LABELS[r.estado]}
                        tone={tonoEmergenciaDashboard(r.estado)}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bcbm-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#25313b]">
                    Mantenimientos próximos
                  </h3>
                  <p className="text-xs text-[#697580]">Programados para los próximos 30 días</p>
                </div>
                <Link href="/mantenimiento" className="text-xs font-semibold text-[#af2029] hover:underline">
                  Ver historial →
                </Link>
              </div>
              <div className="mt-3 divide-y divide-[#edf0f3]">
                {(datos.mantenimientos ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#697580]">
                    No hay mantenimientos programados para los próximos 30 días.
                  </p>
                ) : (
                  (datos.mantenimientos ?? []).map((m) => (
                    <div key={m.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#20282f]">{m.equipo}</span>
                        <Badge label={formatearFecha(m.proximaFecha)} tone="warning" />
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#697580]">{m.descripcion}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Franja de clima en Managua (Open-Meteo bajo demanda) */}
          <div className="bcbm-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff6df] text-[#a6791c]">
                <CloudSun className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">
                  TIEMPO EN MANAGUA
                </div>
                <p className="text-sm font-medium text-[#20282f]">{clima}</p>
                <p className="text-xs text-[#697580]">{climaNota}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={actualizarClima}
              disabled={cargandoClima}
              className="bcbm-btn bcbm-btn-secondary shrink-0"
            >
              {cargandoClima && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Actualizar clima</span>
            </button>
          </div>

          {/* Accesos rápidos */}
          <div>
            <h3 className="mb-3 font-display text-lg font-bold text-[#25313b]">Accesos rápidos</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <QuickCard title="Emergencias" desc="Registra actas, consulta salidas y cierra atenciones." href="/emergencias" cta="Ir a emergencias" />
              <QuickCard title="Despacho en vivo" desc="Cronómetros activos, llegadas y retornos en 1 clic." href="/despacho" cta="Ir a despacho" />
              <QuickCard title="Guardia y turno" desc="Pase de lista Escuadra A/B para filtrar personal presente." href="/guardia" cta="Gestionar guardia" />
              <QuickCard title="Mapa operativo" desc="Emergencias activas, hidrantes y enlaces Google Maps/Waze." href="/mapa" cta="Abrir mapa" />
              <QuickCard title="Pantalla de estación" desc="Tablero TV a pantalla completa sincronizado en vivo." href="/pantalla" cta="Abrir pantalla TV" />
              <QuickCard title="Reportes" desc="Vista previa, impresión y exportación PDF/Excel/CSV." href="/reportes" cta="Abrir reportes" />
            </div>
            <p className="mt-3 text-xs text-[#73808a]">
              Los datos y acciones del panel se ajustan automáticamente a los permisos de tu cuenta.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  iconBg,
  warning,
}: {
  label: string;
  value: number;
  note: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  warning?: boolean;
}) {
  return (
    <div
      className={`bcbm-card p-5 ${warning ? 'border-[#e7d8b0]' : ''}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wider text-[#64727d]">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-full ${iconBg}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div
        className={`mt-2 font-display text-4xl font-bold ${
          warning ? 'text-[#9d7120]' : 'text-[#273640]'
        }`}
      >
        {value.toLocaleString('es-NI')}
      </div>
      <div className="mt-1 text-xs text-[#697580]">{note}</div>
    </div>
  );
}

function QuickCard({
  title,
  desc,
  href,
  cta,
}: {
  title: string;
  desc: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="bcbm-card group flex flex-col justify-between p-4 transition-colors hover:border-[#bc252d]"
    >
      <div>
        <div className="font-display text-base font-bold text-[#25313b]">{title}</div>
        <p className="mt-1 text-xs text-[#697580]">{desc}</p>
      </div>
      <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#af2029] group-hover:underline">
        <span>{cta}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </div>
    </Link>
  );
}

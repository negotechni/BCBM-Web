'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Flame,
  Maximize2,
  Minimize2,
  Radio,
  ShieldCheck,
  Timer,
  Truck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  formatearCronometro,
  nivelAlertaCronometro,
  segundosDesdeManagua,
} from '@/lib/domain/cabina-helpers';
import {
  ESTADO_OPERATIVO_META,
  ESTADO_UNIDAD_LABELS,
  nombreTipoServicio,
  PRIORIDAD_LABELS,
} from '@/lib/domain/constants';
import { ahoraManaguaIso, fechaCompletaManagua, formatearFechaHora } from '@/lib/domain/datetime';
import type {
  EstadoOperativoEmergencia,
  PrioridadEmergencia,
  SalidaView,
  UnidadRow,
} from '@/lib/domain/types';
import {
  guardarSonidoSilenciado,
  reproducirAlertaCabina,
  sonidoEstaSilenciado,
  useCabinaRealtime,
  useLiveTick,
} from '@/lib/realtime/useCabinaRealtime';

interface PantallaData {
  emergenciasActivas: {
    id: number;
    numero_acta: string | null;
    tipo_nombre: string;
    direccion: string | null;
    prioridad: PrioridadEmergencia | null;
    estado: string;
    estado_operativo?: EstadoOperativoEmergencia | null;
    estado_operativo_nota?: string | null;
    fecha_hora: string;
    escuadra: string | null;
  }[];
  salidasEmergencia: SalidaView[];
  salidasOtros: SalidaView[];
  unidades: UnidadRow[];
  turnoActivo: {
    id: number;
    fecha: string;
    escuadra: 'A' | 'B';
    iniciado_en: string;
    presentesCount: number;
  } | null;
}

const PRIO_WEIGHT: Record<string, number> = {
  CRITICA: 0,
  ALTA: 1,
  MEDIA: 2,
  BAJA: 3,
};

export function PantallaEstacionView() {
  const [data, setData] = useState<PantallaData | null>(null);
  const [silenciado, setSilenciado] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [soportaFullscreen, setSoportaFullscreen] = useState(false);
  const ahoraMs = useLiveTick(true, 1000);

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<PantallaData>('/api/pantalla');
      setData(res);
    } catch {
      // Mantiene últimos datos visibles si hay un microcorte de red
    }
  }, []);

  useEffect(() => {
    setSilenciado(sonidoEstaSilenciado());
    setSoportaFullscreen(
      typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled && document.documentElement?.requestFullscreen),
    );
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    void cargar();
    // Respaldo periódico cada 30s adicional a Realtime
    const id = window.setInterval(() => void cargar(), 30000);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.clearInterval(id);
    };
  }, [cargar]);

  const rtEstado = useCabinaRealtime({
    tablas: ['emergencia', 'salida_unidad', 'unidad', 'turno_guardia', 'turno_asistencia'],
    onChange: () => void cargar(),
    onNuevaEmergencia: (em) => {
      const prio = (em.prioridad ?? '').toUpperCase();
      reproducirAlertaCabina(prio === 'CRITICA' ? 'critica' : 'alta');
    },
  });

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().then(() => setFullscreen(true)).catch(() => undefined);
    } else {
      void document.exitFullscreen().then(() => setFullscreen(false)).catch(() => undefined);
    }
  }

  function toggleSonido() {
    const next = !silenciado;
    setSilenciado(next);
    guardarSonidoSilenciado(next);
    if (!next) reproducirAlertaCabina('info', true);
  }

  const relojIso = ahoraManaguaIso();
  const horaActual = relojIso.slice(11, 19);

  const emergencias = [...(data?.emergenciasActivas ?? [])].sort((a, b) => {
    const wa = PRIO_WEIGHT[a.prioridad ?? ''] ?? 9;
    const wb = PRIO_WEIGHT[b.prioridad ?? ''] ?? 9;
    return wa - wb;
  });

  const salidasActivas = [
    ...(data?.salidasEmergencia ?? []).map((s) => ({ ...s, _otros: false })),
    ...(data?.salidasOtros ?? []).map((s) => ({ ...s, _otros: true })),
  ];

  const unidades = data?.unidades ?? [];
  const dispCount = unidades.filter((u) => u.estado === 'DISPONIBLE').length;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0f1419] text-slate-100">
      {/* Encabezado institucional TV */}
      <header className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-[#3a1a20] bg-[#59161c] px-4 py-3 sm:px-5 sm:py-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-lg">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow">
            <Image
              src="/images/logo-bcbm.png"
              alt="BCBM"
              width={40}
              height={40}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] sm:tracking-[0.18em] text-[#edc773]">
              BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-bold tracking-wide text-white">
              TABLERO DE CABINA EN VIVO
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {data?.turnoActivo ? (
            <div className="rounded-lg border border-[#2f7c50] bg-[#163a27] px-3 py-1.5 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#8be0ae]">
                GUARDIA ACTIVA
              </div>
              <div className="font-display text-sm sm:text-base font-bold text-white">
                Escuadra {data.turnoActivo.escuadra} · {data.turnoActivo.presentesCount} presentes
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#8c6b22] bg-[#3b2c0d] px-3 py-1.5 text-xs text-[#f5d482]">
              Sin guardia iniciada
            </div>
          )}

          <div className="rounded-lg bg-[#3b0e12] px-3 sm:px-4 py-1.5 text-right border border-[#843b40]">
            <div className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-white">{horaActual}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#e0bfc2]">
              {fechaCompletaManagua()} · Managua
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              rtEstado === 'CONECTADO'
                ? 'bg-[#194a2f] text-[#7be6a7]'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
            {rtEstado === 'CONECTADO' ? 'EN VIVO' : 'SYNC'}
          </span>

          <button
            type="button"
            onClick={toggleSonido}
            className="rounded-md border border-[#843b40] bg-[#6d1f26] p-2 text-white hover:bg-[#842932]"
            title={silenciado ? 'Activar sonido' : 'Silenciar sonido'}
            aria-label={silenciado ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {silenciado ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {soportaFullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-md border border-[#843b40] bg-[#6d1f26] p-2 text-white hover:bg-[#842932]"
              title="Pantalla completa"
              aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            >
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-xs font-bold text-[#59161c] hover:bg-[#f2dfe1]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a cabina</span>
          </Link>
        </div>
      </header>

      {/* Cuerpo principal en 2 columnas de alto contraste */}
      <main className="grid flex-1 grid-cols-1 gap-4 sm:gap-5 p-3 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:grid-cols-12">
        {/* Emergencias activas */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#161d24] p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#ef5350]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                EMERGENCIAS ACTIVAS
              </h2>
            </div>
            <span className="rounded-full bg-[#b8242c] px-3 py-0.5 font-mono text-sm font-bold text-white">
              {emergencias.length}
            </span>
          </div>

          {emergencias.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-12 text-center text-slate-400">
              <ShieldCheck className="h-12 w-12 text-emerald-500/70" />
              <p className="mt-2 font-display text-lg font-semibold text-slate-200">
                Sin emergencias abiertas
              </p>
              <p className="text-xs text-slate-400">Estación en apresto normal</p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto">
              {emergencias.map((em) => {
                const segs = segundosDesdeManagua(em.fecha_hora, ahoraMs);
                const esCritica = em.prioridad === 'CRITICA';
                const esAlta = em.prioridad === 'ALTA';
                return (
                  <div
                    key={em.id}
                    className={`rounded-lg border-l-4 p-3.5 ${
                      esCritica
                        ? 'border-l-[#ff4757] bg-[#2a1418] ring-1 ring-[#b8242c]/60'
                        : esAlta
                          ? 'border-l-[#f5a623] bg-[#251f15]'
                          : 'border-l-[#4da3ff] bg-[#1b242d]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold text-white">
                        {em.numero_acta ? `Acta ${em.numero_acta}` : `Emergencia #${em.id}`} ·{' '}
                        {em.tipo_nombre}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {em.estado_operativo && em.estado_operativo in ESTADO_OPERATIVO_META && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-xs font-bold text-emerald-200">
                            {ESTADO_OPERATIVO_META[em.estado_operativo].label}
                          </span>
                        )}
                        {em.prioridad && (
                          <span
                            className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${
                              esCritica
                                ? 'bg-[#e53935] text-white'
                                : esAlta
                                  ? 'bg-[#d79a1e] text-slate-950'
                                  : 'bg-slate-700 text-slate-100'
                            }`}
                          >
                            {PRIORIDAD_LABELS[em.prioridad]}
                          </span>
                        )}
                      </div>
                    </div>
                    {em.estado_operativo_nota && (
                      <p className="mt-1 text-xs font-semibold text-emerald-300">
                        Radio: {em.estado_operativo_nota}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-slate-200">
                      {em.direccion || 'Sin dirección registrada'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        Apertura: {formatearFechaHora(em.fecha_hora, '—', false)}
                        {em.escuadra ? ` · Escuadra ${em.escuadra}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-[#edc773]">
                        <Timer className="h-3.5 w-3.5" />
                        {formatearCronometro(segs)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Unidades fuera con cronómetros en vivo */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#161d24] p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-[#edc773]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                UNIDADES EN MOVIMIENTO
              </h2>
            </div>
            <span className="rounded-full bg-slate-800 px-3 py-0.5 font-mono text-sm font-bold text-[#edc773]">
              {salidasActivas.length} fuera
            </span>
          </div>

          {salidasActivas.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-12 text-center text-slate-400">
              <Truck className="h-12 w-12 text-slate-600" />
              <p className="mt-2 font-display text-lg font-semibold text-slate-200">
                Todas las unidades están en estación
              </p>
              <p className="text-xs text-slate-400">
                {dispCount} de {unidades.length} unidades disponibles para despacho inmediato
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {salidasActivas.map((s) => {
                const enEscena = !s._otros && Boolean(s.llegada);
                const segs = segundosDesdeManagua(enEscena ? s.llegada : s.salida, ahoraMs);
                const alerta = nivelAlertaCronometro({
                  enEscena,
                  segundos: segs,
                  esOtroServicio: s._otros,
                });
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-4 ${
                      alerta.nivel === 'danger'
                        ? 'border-[#e53935] bg-[#2a1418]'
                        : alerta.nivel === 'warning'
                          ? 'border-[#d7a735] bg-[#262013]'
                          : s._otros
                            ? 'border-sky-800 bg-[#132230]'
                            : 'border-slate-700 bg-[#1c2630]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-2xl font-bold text-white">
                          {s.unidad_codigo}
                        </div>
                        <div className="text-xs font-semibold text-slate-300">
                          {s._otros
                            ? nombreTipoServicio(s.tipo_servicio)
                            : s.numero_acta
                              ? `Acta ${s.numero_acta}`
                              : `Emergencia #${s.emergencia_id}`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`font-mono text-2xl font-bold ${
                            alerta.nivel === 'danger'
                              ? 'text-[#ff6b6b]'
                              : alerta.nivel === 'warning'
                                ? 'text-[#ffd166]'
                                : 'text-[#6ee7b7]'
                          }`}
                        >
                          {formatearCronometro(segs)}
                        </div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          {s._otros ? 'En servicio' : enEscena ? 'En escena' : 'En camino'}
                        </div>
                      </div>
                    </div>

                    {alerta.etiqueta && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded bg-[#b8242c] px-2 py-0.5 text-xs font-bold text-white">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>{alerta.etiqueta}</span>
                      </div>
                    )}

                    <div className="mt-2.5 text-xs text-slate-300">
                      <div>
                        <strong>Operador:</strong> {s.operador.nombre}
                        {s.jefe ? ` · Jefe: ${s.jefe.nombre}` : ''}
                      </div>
                      <div className="mt-0.5 truncate text-slate-400">
                        {s.detalle || 'Sin referencia adicional'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Estado general de la flota */}
        <section className="rounded-xl border border-slate-800 bg-[#161d24] p-4 lg:col-span-12">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-slate-200">
              ESTADO DE FLOTA ({dispCount}/{unidades.length} DISPONIBLES)
            </h2>
            <div className="flex flex-wrap gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Disponible
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> En emergencia
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> En servicio
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Mantenimiento
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {unidades.map((u) => {
              const cls =
                u.estado === 'DISPONIBLE'
                  ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200'
                  : u.estado === 'EN_EMERGENCIA'
                    ? 'border-rose-600 bg-rose-950/70 text-rose-100'
                    : u.estado === 'EN_SERVICIO'
                      ? 'border-sky-600 bg-sky-950/70 text-sky-100'
                      : 'border-amber-600 bg-amber-950/60 text-amber-200';
              return (
                <div key={u.id} className={`rounded-lg border px-3 py-2 text-center ${cls}`}>
                  <div className="font-display text-lg font-bold">{u.codigo}</div>
                  <div className="truncate text-[10px] opacity-85">{u.tipo}</div>
                  <div className="mt-0.5 text-[10px] font-bold uppercase">
                    {ESTADO_UNIDAD_LABELS[u.estado]}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

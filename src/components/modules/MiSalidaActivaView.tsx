'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ambulance,
  Camera,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  ExternalLink,
  FileDown,
  Flame,
  Loader2,
  MapPin,
  MapPinCheck,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  Timer,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  formatearCronometro,
  segundosDesdeManagua,
  urlGoogleMaps,
  urlWaze,
} from '@/lib/domain/cabina-helpers';
import {
  ESTADO_EMERGENCIA_LABELS,
  nombreTipoServicio,
  PRIORIDAD_LABELS,
} from '@/lib/domain/constants';
import { ahoraManaguaIso, formatearFechaHora } from '@/lib/domain/datetime';
import type { EmergenciaRow, Rol, SalidaView } from '@/lib/domain/types';
import { useGpsTransmisor } from '@/lib/gps/GpsTransmisorContext';
import { useCabinaRealtime, useLiveTick } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { DateTimeInput } from '@/components/ui/DateTimeInput';
import { EvidenciasPanel } from '@/components/ui/EvidenciasPanel';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { Modal } from '@/components/ui/Modal';
import { ActaOficialPanel } from './ActaOficialPanel';
import { EstadoOperativoSelector } from './EstadoOperativoSelector';

interface MiSalidaItem {
  salida: SalidaView;
  unidadTipo: string;
  esAmbulancia: boolean;
  esEmergencia: boolean;
  rolEnSalida: string;
  permisos: {
    puedeMarcarLlegada: boolean;
    puedeEditarEstadoYActa: boolean;
    puedeSubirEvidencia: boolean;
  };
  emergencia: EmergenciaRow | null;
}

export function MiSalidaActivaView() {
  const {
    transmitiendo: gpsTransmitiendo,
    iniciando: gpsIniciando,
    unidadActiva: gpsUnidadActiva,
    iniciarTransmision: iniciarGpsGlobal,
    detenerTransmision: detenerGpsGlobal,
  } = useGpsTransmisor();
  const [items, setItems] = useState<MiSalidaItem[]>([]);
  const [selectedSalidaId, setSelectedSalidaId] = useState<number | null>(null);
  const [modoSupervision, setModoSupervision] = useState(false);
  const [rolUsuario, setRolUsuario] = useState<Rol | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<'operacion' | 'acta' | 'fotos'>('operacion');
  const [busyLlegada, setBusyLlegada] = useState(false);

  // Modal hora manual de llegada
  const [modalHora, setModalHora] = useState(false);
  const [fechaLlegadaManual, setFechaLlegadaManual] = useState(ahoraManaguaIso());
  const [horaError, setHoraError] = useState<string | null>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        sesion: { username: string; rol: Rol; bomberoId: number | null };
        modoSupervisionCabina: boolean;
        salidas: MiSalidaItem[];
      }>('/api/mi-salida');
      setItems(res.salidas);
      setModoSupervision(res.modoSupervisionCabina);
      setRolUsuario(res.sesion.rol);
      setSelectedSalidaId((prev) =>
        prev && res.salidas.some((x) => x.salida.id === prev)
          ? prev
          : (res.salidas[0]?.salida.id ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar tu salida activa.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCabinaRealtime({
    tablas: ['salida_unidad', 'emergencia'],
    onChange: () => {
      void cargar(true);
    },
  });

  const tieneActivas = useMemo(() => items.some((i) => !i.salida.retorno), [items]);
  const ahoraMs = useLiveTick(tieneActivas, 1000);

  const actual = useMemo(
    () => items.find((i) => i.salida.id === selectedSalidaId) ?? items[0] ?? null,
    [items, selectedSalidaId],
  );

  async function marcarLlegadaAhora() {
    if (!actual || busyLlegada) return;
    setBusyLlegada(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        `/api/despacho/${actual.salida.id}/llegada`,
        {
          method: 'POST',
          body: JSON.stringify({ fecha: ahoraManaguaIso() }),
        },
      );
      setOkMsg(`${actual.salida.unidad_codigo}: ${res.mensaje} (sincronizado con cabina).`);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la llegada.');
    } finally {
      setBusyLlegada(false);
    }
  }

  async function confirmarLlegadaManual(e: React.FormEvent) {
    e.preventDefault();
    if (!actual || busyLlegada) return;
    setBusyLlegada(true);
    setHoraError(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        `/api/despacho/${actual.salida.id}/llegada`,
        {
          method: 'POST',
          body: JSON.stringify({ fecha: fechaLlegadaManual }),
        },
      );
      setModalHora(false);
      setOkMsg(`${actual.salida.unidad_codigo}: ${res.mensaje}`);
      await cargar(true);
    } catch (err) {
      setHoraError(err instanceof Error ? err.message : 'No se pudo registrar la hora de llegada.');
    } finally {
      setBusyLlegada(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Cabecera compacta móvil */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#e0e6ec] bg-white p-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#a6232a]">
            <Radio className="h-3.5 w-3.5" />
            <span>Operación en escena · BCBM</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#20282f]">
            Mi salida activa
          </h1>
          <p className="text-xs text-[#697580]">
            Reporta llegada, situación por radio, fotos y acta oficial con firma táctil directo desde
            el teléfono.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/rastreo"
            className="bcbm-btn bcbm-btn-secondary border-[#bde0cb] bg-[#f4fbf7] text-[#1c6b42] hover:bg-[#e5f6ec] text-xs"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>GPS vivo</span>
          </Link>
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={loading}
            className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs"
            aria-label="Actualizar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {modoSupervision && items.length > 0 && (
        <div className="rounded-xl border border-[#bfd7fa] bg-[#eff6ff] px-3.5 py-2.5 text-xs text-[#1e40af]">
          <strong>Vista de supervisión ({rolUsuario}):</strong> no tienes una salida personal asignada,
          se muestran las salidas activas de la estación para seguimiento o pruebas.
        </div>
      )}

      {/* Selector rápido si el usuario tiene más de una salida abierta */}
      {items.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {items.map((it) => {
            const active = actual?.salida.id === it.salida.id;
            return (
              <button
                key={it.salida.id}
                type="button"
                onClick={() => setSelectedSalidaId(it.salida.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#651a21] bg-[#651a21] text-white'
                    : 'border-[#dce2e8] bg-white text-[#34414c] hover:bg-[#f4f6f8]'
                }`}
              >
                <Truck className="h-3.5 w-3.5" />
                <span>{it.salida.unidad_codigo}</span>
                {it.emergencia && (
                  <span className="opacity-80">
                    · {it.emergencia.numero_acta || `#${it.emergencia.id}`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="bcbm-card py-16 text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#b8242c]" />
          <p className="mt-2.5 text-xs font-medium text-[#697580]">
            Consultando tu asignación operativa…
          </p>
        </div>
      ) : !actual ? (
        <div className="bcbm-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#eaf7ef] text-[#1f6b40]">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h2 className="mt-3 font-display text-lg font-bold text-[#20282f]">
            Sin salidas activas en este momento
          </h2>
          <p className="mt-1 max-w-md text-xs sm:text-sm text-[#697580]">
            Cuando cabina te despache en una emergencia o servicio, aparecerá aquí automáticamente en
            tiempo real con la dirección, mapa, botones de radio y formulario del acta.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/rastreo" className="bcbm-btn bcbm-btn-primary text-xs">
              <Radio className="h-3.5 w-3.5" />
              <span>Abrir GPS en vivo</span>
            </Link>
            <Link href="/unidades" className="bcbm-btn bcbm-btn-secondary text-xs">
              <Truck className="h-3.5 w-3.5" />
              <span>Ver unidades</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tarjeta Hero de la unidad y emergencia */}
          <div className="overflow-hidden rounded-2xl border border-[#dce2e8] bg-white shadow-sm">
            <div
              className={`p-4 sm:p-5 text-white ${
                actual.esEmergencia
                  ? 'bg-gradient-to-r from-[#5c161d] via-[#751b24] to-[#9b1c26]'
                  : 'bg-gradient-to-r from-[#1e3a5f] to-[#1d4ed8]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 font-display text-base font-extrabold text-[#f8d778]">
                      {actual.esAmbulancia ? (
                        <Ambulance className="h-4 w-4" />
                      ) : (
                        <Truck className="h-4 w-4" />
                      )}
                      {actual.salida.unidad_codigo}
                    </span>
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                      {actual.rolEnSalida}
                    </span>
                    {actual.emergencia?.prioridad && (
                      <span className="rounded-full bg-[#f59e0b] px-2.5 py-0.5 text-[11px] font-extrabold text-[#20282f]">
                        Prioridad {PRIORIDAD_LABELS[actual.emergencia.prioridad]}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                    {actual.esEmergencia && actual.emergencia
                      ? `${actual.emergencia.numero_acta ? `Acta ${actual.emergencia.numero_acta}` : `Emergencia #${actual.emergencia.id}`} · ${actual.emergencia.tipo_nombre || 'Sin clasificar'}`
                      : `Servicio #${actual.salida.otro_servicio_id} · ${nombreTipoServicio(actual.salida.tipo_servicio)}`}
                  </h2>
                </div>

                {/* Cronómetro en vivo */}
                {(() => {
                  const s = actual.salida;
                  const activa = !s.retorno;
                  const enLugar = Boolean(s.llegada) && !s.retorno;
                  const segs = activa
                    ? segundosDesdeManagua(enLugar ? s.llegada : s.salida, ahoraMs)
                    : 0;
                  return (
                    <div className="rounded-xl bg-black/25 px-3.5 py-2 text-right backdrop-blur-xs">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                        {s.retorno
                          ? 'Unidad retornó · Acta abierta'
                          : enLugar
                            ? 'En escena'
                            : actual.esEmergencia
                              ? 'En ruta'
                              : 'En servicio'}
                      </div>
                      <div className="flex items-center justify-end gap-1.5 font-mono text-lg font-extrabold text-[#fde08d]">
                        <Timer className="h-4 w-4" />
                        <span>{activa ? formatearCronometro(segs) : 'Finalizada'}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Dirección + Botones grandes de navegación */}
              <div className="mt-3.5 rounded-xl bg-black/20 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-xs sm:text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f8d778]" />
                  <span className="font-medium">
                    {actual.emergencia?.direccion || actual.salida.detalle || 'Sin dirección registrada'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {actual.emergencia?.latitud !== null &&
                    actual.emergencia?.latitud !== undefined &&
                    actual.emergencia?.longitud !== null &&
                    actual.emergencia?.longitud !== undefined && (
                      <>
                        <a
                          href={urlWaze(actual.emergencia.latitud, actual.emergencia.longitud)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-[#1d4ed8] shadow-xs hover:bg-[#eff6ff]"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          <span>Ir con Waze</span>
                        </a>
                        <a
                          href={urlGoogleMaps(actual.emergencia.latitud, actual.emergencia.longitud)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-bold text-[#20282f] hover:bg-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Google Maps</span>
                        </a>
                      </>
                    )}
                  {actual.esEmergencia &&
                    (actual.emergencia?.latitud === null ||
                      actual.emergencia?.latitud === undefined) && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white/85">
                        <MapPin className="h-3 w-3 text-[#f8d778]" />
                        <span>Sin pin GPS (cuando cabina pegue la ubicación aparecerá Waze/Maps aquí)</span>
                      </span>
                    )}
                  {actual.emergencia?.telefono && (
                    <a
                      href={`tel:${actual.emergencia.telefono}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Llamar ({actual.emergencia.telefono})</span>
                    </a>
                  )}
                  {actual.emergencia && (
                    <a
                      href={`/api/emergencias/${actual.emergencia.id}/acta-pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF Acta</span>
                    </a>
                  )}
                  {(gpsTransmitiendo || gpsIniciando) &&
                  gpsUnidadActiva?.id === actual.salida.unidad_id ? (
                    <button
                      type="button"
                      onClick={() => void detenerGpsGlobal()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#15803d]"
                      title="GPS activo en segundo plano. Pulsa para detener."
                    >
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      <span>
                        {gpsIniciando
                          ? `Conectando GPS ${actual.salida.unidad_codigo}…`
                          : `GPS en vivo (${actual.salida.unidad_codigo}) · Detener`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        iniciarGpsGlobal({
                          id: actual.salida.unidad_id,
                          codigo: actual.salida.unidad_codigo,
                          tipo: actual.unidadTipo,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/35 bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                      title="Activa la transmisión GPS de esta unidad; seguirá activa aunque cambies de módulo"
                    >
                      <Radio className="h-3.5 w-3.5 text-[#86efac]" />
                      <span>Activar GPS ({actual.salida.unidad_codigo})</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Botón grande de Llegada Oficial + Horarios */}
            <div className="p-4 space-y-3 border-b border-[#edf0f3] bg-[#fafbfc]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#546470]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#651a21]" />
                  Salida: <strong className="font-mono text-[#20282f]">{formatearFechaHora(actual.salida.salida, '—', false)}</strong>
                </span>
                {actual.esEmergencia && (
                  <span>
                    Llegada oficial:{' '}
                    <strong className="font-mono text-[#20282f]">
                      {actual.salida.llegada
                        ? formatearFechaHora(actual.salida.llegada, '—', false)
                        : 'Pendiente'}
                    </strong>
                  </span>
                )}
                <span>
                  Retorno:{' '}
                  <strong className="font-mono text-[#20282f]">
                    {actual.salida.retorno
                      ? formatearFechaHora(actual.salida.retorno, '—', false)
                      : 'Pendiente (registra cabina)'}
                  </strong>
                </span>
              </div>

              {actual.permisos.puedeMarcarLlegada && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyLlegada}
                    onClick={() => void marcarLlegadaAhora()}
                    className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#b8242c] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#991b22] disabled:opacity-60"
                  >
                    {busyLlegada ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Zap className="h-4 w-4 text-[#fde08d]" />
                    )}
                    <span>MARCAR LLEGADA A ESCENA AHORA ({actual.salida.unidad_codigo})</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyLlegada}
                    onClick={() => {
                      setHoraError(null);
                      setFechaLlegadaManual(ahoraManaguaIso());
                      setModalHora(true);
                    }}
                    className="bcbm-btn bcbm-btn-secondary py-3 text-xs"
                  >
                    <MapPinCheck className="h-4 w-4" />
                    <span>Otra hora…</span>
                  </button>
                </div>
              )}

              {actual.esEmergencia && actual.salida.llegada && !actual.salida.retorno && (
                <div className="flex items-center gap-2 rounded-xl border border-[#bde0cb] bg-[#effaf3] px-3.5 py-2.5 text-xs font-semibold text-[#1f6b40]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Llegada oficial registrada a las{' '}
                    <strong>{formatearFechaHora(actual.salida.llegada, '—', false)}</strong>. Al
                    finalizar en escena, reporta retorno a cabina por radio.
                  </span>
                </div>
              )}
            </div>

            {/* Pestañas táctiles para celular */}
            {actual.esEmergencia && actual.emergencia && (
              <div className="grid grid-cols-3 border-b border-[#e5eaee] bg-white p-1.5 gap-1">
                <button
                  type="button"
                  onClick={() => setSubTab('operacion')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition-colors ${
                    subTab === 'operacion'
                      ? 'bg-[#651a21] text-white'
                      : 'text-[#4f5f6d] hover:bg-[#f1f5f9]'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Radio y Datos</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('fotos')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition-colors ${
                    subTab === 'fotos'
                      ? 'bg-[#651a21] text-white'
                      : 'text-[#4f5f6d] hover:bg-[#f1f5f9]'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Fotos</span>
                </button>
                <button
                  type="button"
                  disabled={!actual.permisos.puedeEditarEstadoYActa}
                  onClick={() => setSubTab('acta')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition-colors disabled:opacity-45 ${
                    subTab === 'acta'
                      ? 'bg-[#651a21] text-white'
                      : 'text-[#4f5f6d] hover:bg-[#f1f5f9]'
                  }`}
                >
                  <ClipboardEdit className="h-3.5 w-3.5" />
                  <span>Acta y Firmas</span>
                </button>
              </div>
            )}

            {/* CONTENIDO DE PESTAÑAS */}
            <div className="p-4 space-y-4">
              {(!actual.esEmergencia || subTab === 'operacion') && (
                <>
                  {/* Selector rápido de Situación por Radio */}
                  {actual.esEmergencia && actual.emergencia && actual.permisos.puedeEditarEstadoYActa && (
                    <EstadoOperativoSelector
                      emergenciaId={actual.emergencia.id}
                      estadoActa={actual.emergencia.estado}
                      estadoActual={actual.emergencia.estado_operativo}
                      notaActual={actual.emergencia.estado_operativo_nota}
                      actualizadoEn={actual.emergencia.estado_operativo_actualizado_en}
                      tipoNombre={actual.emergencia.tipo_nombre}
                      actaFormato={actual.emergencia.acta_formato}
                      unidades={[actual.salida.unidad_codigo]}
                      onUpdated={(msg) => {
                        setOkMsg(msg);
                        void cargar(true);
                      }}
                      onError={(msg) => setError(msg)}
                    />
                  )}

                  {/* Información de llamada y tripulación */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#e3e8ee] bg-[#fafbfc] p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-[#651a21]">
                        <Flame className="h-3.5 w-3.5" />
                        <span>Detalle del incidente</span>
                      </div>
                      {actual.emergencia ? (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-[#697580]">Estado acta:</span>
                            <Badge label={ESTADO_EMERGENCIA_LABELS[actual.emergencia.estado]} />
                          </div>
                          <div>
                            <span className="text-[#697580]">Solicitante:</span>{' '}
                            <strong className="text-[#20282f]">
                              {actual.emergencia.solicitante || '—'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#697580]">Descripción:</span>{' '}
                            <span className="text-[#34414c]">
                              {actual.emergencia.descripcion || 'Sin descripción adicional.'}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <span className="text-[#697580]">Departamento / Escuadra:</span>{' '}
                            <strong>{actual.salida.escuadra_departamento || '—'}</strong>
                          </div>
                          <div>
                            <span className="text-[#697580]">Detalle:</span>{' '}
                            <span>{actual.salida.detalle || '—'}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#e3e8ee] bg-[#fafbfc] p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-[#651a21]">
                        <Users className="h-3.5 w-3.5" />
                        <span>Tripulación a bordo ({actual.salida.participantes.length})</span>
                      </div>
                      <div>
                        <span className="text-[#697580]">Operador:</span>{' '}
                        <strong className="text-[#20282f]">{actual.salida.operador.nombre}</strong>
                      </div>
                      <div>
                        <span className="text-[#697580]">Jefe de unidad:</span>{' '}
                        <strong className="text-[#20282f]">
                          {actual.salida.jefe?.nombre ?? 'No asignado'}
                        </strong>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {actual.salida.participantes.map((p) => (
                          <span
                            key={p.id}
                            className="rounded-full border border-[#dce3ea] bg-white px-2 py-0.5 text-[11px] font-medium text-[#34414c]"
                          >
                            {p.nombre}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {actual.esEmergencia && actual.emergencia && subTab === 'fotos' && (
                <EvidenciasPanel
                  entidad="EMERGENCIA"
                  entidadId={actual.emergencia.id}
                  puedeSubir={actual.permisos.puedeSubirEvidencia}
                />
              )}

              {actual.esEmergencia &&
                actual.emergencia &&
                subTab === 'acta' &&
                actual.permisos.puedeEditarEstadoYActa && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-[#e8cc84] bg-[#fffaf0] px-3.5 py-2.5 text-xs text-[#7a5410]">
                      <strong>Llenado en escena:</strong> todo lo que guardes aquí (incluyendo las
                      firmas táctiles) queda sincronizado en tiempo real con cabina. El cierre
                      definitivo del acta lo realiza cabina al confirmar el retorno.
                    </div>
                    <ActaOficialPanel
                      key={`campo-acta-${actual.emergencia.id}-${actual.emergencia.version}-${actual.emergencia.acta_formato ?? ''}`}
                      acta={actual.emergencia}
                      onSaved={() => {
                        setOkMsg('Datos del acta y firmas sincronizados con cabina.');
                        void cargar(true);
                      }}
                    />
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Modal hora manual de llegada */}
      <Modal
        open={modalHora}
        onClose={() => !busyLlegada && setModalHora(false)}
        title={`Registrar llegada · ${actual?.salida.unidad_codigo ?? ''}`}
        subtitle="Si llegaste hace unos minutos y deseas indicar la hora exacta."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={busyLlegada}
              onClick={() => setModalHora(false)}
              className="bcbm-btn bcbm-btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-llegada-campo"
              disabled={busyLlegada}
              className="bcbm-btn bcbm-btn-primary"
            >
              {busyLlegada && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Confirmar llegada</span>
            </button>
          </>
        }
      >
        <form id="form-llegada-campo" onSubmit={confirmarLlegadaManual} className="space-y-3">
          <FeedbackBanner tipo="error" mensaje={horaError} />
          <DateTimeInput
            id="campo-llegada-dt"
            label="Fecha y hora de llegada a escena (Managua)"
            value={fechaLlegadaManual}
            onChange={setFechaLlegadaManual}
            required
          />
        </form>
      </Modal>
    </div>
  );
}

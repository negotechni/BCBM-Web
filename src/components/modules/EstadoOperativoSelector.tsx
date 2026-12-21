'use client';

import { useEffect, useState } from 'react';
import {
  Ambulance,
  Check,
  Flame,
  Loader2,
  MessageSquarePlus,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  detectarPerfilOperativoEmergencia,
  ESTADO_OPERATIVO_META,
  ESTADOS_OPERATIVOS_POR_GRUPO,
  type GrupoEstadoOperativo,
} from '@/lib/domain/constants';
import { formatearFechaHora } from '@/lib/domain/datetime';
import type { EstadoEmergenciaDb, EstadoOperativoEmergencia } from '@/lib/domain/types';
import { Badge } from '@/components/ui/Badge';

const HOSPITALES_RAPIDOS = [
  { codigo: 'H-1', nombre: 'Vélez Paiz' },
  { codigo: 'H-2', nombre: 'Lenín Fonseca' },
  { codigo: 'H-3', nombre: 'Manolo Morales' },
  { codigo: 'H-4', nombre: 'Bautista' },
  { codigo: 'H-8', nombre: 'Militar' },
  { codigo: 'H-9', nombre: 'Alemán' },
  { codigo: 'H-11', nombre: 'La Mascota' },
  { codigo: 'H-14', nombre: 'Vivian Pellas' },
] as const;

function estiloBotonEstado(
  tone: 'ok' | 'danger' | 'warning' | 'info' | 'neutral',
  activo: boolean,
): string {
  if (activo) {
    switch (tone) {
      case 'ok':
        return 'border-[#1f6b40] bg-[#1f6b40] text-white shadow-xs ring-2 ring-[#1f6b40]/25';
      case 'danger':
        return 'border-[#b8242c] bg-[#b8242c] text-white shadow-xs ring-2 ring-[#b8242c]/25';
      case 'warning':
        return 'border-[#c27803] bg-[#d97706] text-white shadow-xs ring-2 ring-[#d97706]/25';
      case 'info':
        return 'border-[#1d4ed8] bg-[#1d4ed8] text-white shadow-xs ring-2 ring-[#1d4ed8]/25';
      default:
        return 'border-[#334155] bg-[#334155] text-white shadow-xs ring-2 ring-[#334155]/20';
    }
  }
  switch (tone) {
    case 'ok':
      return 'border-[#c4e3d0] bg-[#f3fbf6] text-[#1f6b40] hover:bg-[#e4f6eb]';
    case 'danger':
      return 'border-[#f4c2c7] bg-[#fff5f6] text-[#a31d25] hover:bg-[#fde8ea]';
    case 'warning':
      return 'border-[#f0db9d] bg-[#fffbf0] text-[#8a5d10] hover:bg-[#fef2cf]';
    case 'info':
      return 'border-[#bfd7fa] bg-[#f3f8ff] text-[#1d4ed8] hover:bg-[#e3effe]';
    default:
      return 'border-[#d7dfe8] bg-[#f8fafc] text-[#42505b] hover:bg-[#edf1f5]';
  }
}

export function EstadoOperativoBadge({
  estado,
  nota,
  compact = false,
}: {
  estado?: EstadoOperativoEmergencia | null;
  nota?: string | null;
  compact?: boolean;
}) {
  if (!estado || !(estado in ESTADO_OPERATIVO_META)) return null;
  const meta = ESTADO_OPERATIVO_META[estado];
  return (
    <span
      title={nota ? `${meta.label} — ${nota}` : meta.descripcion}
      className="inline-flex items-center gap-1"
    >
      <Badge label={compact ? meta.shortLabel : meta.label} tone={meta.tone} />
    </span>
  );
}

export function EstadoOperativoSelector({
  emergenciaId,
  estadoActa,
  estadoActual,
  notaActual,
  actualizadoEn,
  tipoNombre,
  actaFormato,
  unidades = [],
  compact = false,
  onUpdated,
  onError,
}: {
  emergenciaId: number;
  estadoActa: EstadoEmergenciaDb;
  estadoActual?: EstadoOperativoEmergencia | null;
  notaActual?: string | null;
  actualizadoEn?: string | null;
  tipoNombre?: string | null;
  actaFormato?: string | null;
  unidades?: string[];
  compact?: boolean;
  onUpdated?: (mensaje: string) => void;
  onError?: (mensaje: string) => void;
}) {
  const perfilSugerido = detectarPerfilOperativoEmergencia({
    tipoNombre,
    actaFormato,
    unidades,
  });

  const [grupo, setGrupo] = useState<GrupoEstadoOperativo>(perfilSugerido);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [editandoNota, setEditandoNota] = useState(false);
  const [notaTexto, setNotaTexto] = useState(notaActual ?? '');

  useEffect(() => {
    setGrupo(perfilSugerido);
  }, [emergenciaId, perfilSugerido]);

  useEffect(() => {
    setNotaTexto(notaActual ?? '');
  }, [emergenciaId, notaActual]);

  const cerrada = estadoActa === 'CERRADA';
  const metaActual =
    estadoActual && estadoActual in ESTADO_OPERATIVO_META
      ? ESTADO_OPERATIVO_META[estadoActual]
      : null;

  async function aplicarEstado(
    nuevoEstado: EstadoOperativoEmergencia | null,
    notaOverride?: string | null,
  ) {
    if (busyCode !== null || cerrada) return;
    setBusyCode(nuevoEstado ?? 'CLEAR');
    try {
      const notaFinal =
        notaOverride !== undefined
          ? notaOverride
          : nuevoEstado === null
            ? null
            : notaTexto.trim() || null;

      const res = await apiFetch<{ mensaje: string }>(
        `/api/emergencias/${emergenciaId}/estado-operativo`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            estado_operativo: nuevoEstado,
            nota: notaFinal,
          }),
        },
      );
      setEditandoNota(false);
      onUpdated?.(res.mensaje);
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado operativo.',
      );
    } finally {
      setBusyCode(null);
    }
  }

  const opciones = ESTADOS_OPERATIVOS_POR_GRUPO[grupo];
  const mostrarChipsHospital =
    !cerrada &&
    (grupo === 'AMBULANCIA' ||
      estadoActual === 'TRASLADO_HOSPITAL' ||
      estadoActual === 'ENTREGADO_HOSPITAL');

  return (
    <div
      className={`rounded-xl border border-[#e1e7ed] bg-[#f8fafc] ${
        compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      {/* Encabezado: situación actual + selector de grupo (Incendios / Ambulancia / General) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#651a21]">
            <Radio className="h-3.5 w-3.5 text-[#b8242c]" />
            <span>Situación por radio</span>
          </span>
          {metaActual ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge label={metaActual.label} tone={metaActual.tone} />
              {actualizadoEn && (
                <span className="text-[10px] font-mono font-semibold text-[#697580]">
                  {formatearFechaHora(actualizadoEn, '', false)}
                </span>
              )}
              {notaActual && (
                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-[#34414c] border border-[#dce3ea]">
                  {notaActual}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px] italic text-[#7a8793]">
              Sin reporte táctico aún
            </span>
          )}
        </div>

        {!cerrada && (
          <div className="flex items-center gap-1 rounded-lg border border-[#dce3ea] bg-white p-0.5 text-[11px]">
            {(
              [
                { id: 'INCENDIO', label: 'Incendio', icon: Flame },
                { id: 'AMBULANCIA', label: 'Ambulancia', icon: Ambulance },
                { id: 'GENERAL', label: 'General', icon: ShieldCheck },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = grupo === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGrupo(id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold transition-colors ${
                    active
                      ? 'bg-[#651a21] text-white'
                      : 'text-[#546470] hover:bg-[#f1f5f9] hover:text-[#20282f]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Botones rápidos de 1 clic para actualizar estado por radio */}
      {!cerrada && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {opciones.map((code) => {
              const meta = ESTADO_OPERATIVO_META[code];
              const activo = estadoActual === code;
              const cargando = busyCode === code;
              return (
                <button
                  key={code}
                  type="button"
                  disabled={busyCode !== null}
                  onClick={() => void aplicarEstado(code)}
                  title={meta.descripcion}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-60 ${estiloBotonEstado(
                    meta.tone,
                    activo,
                  )}`}
                >
                  {cargando ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : activo ? (
                    <Check className="h-3 w-3" />
                  ) : null}
                  <span>{meta.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={busyCode !== null}
              onClick={() => setEditandoNota((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#c7d1dc] bg-white px-2 py-1 text-[11px] font-semibold text-[#4f5f6d] hover:border-[#651a21] hover:text-[#651a21]"
              title="Agregar o editar nota rápida de radio (ej. hospital destino o detalle)"
            >
              <MessageSquarePlus className="h-3 w-3" />
              <span>{notaActual ? 'Editar nota' : '+ Nota / Hospital'}</span>
            </button>

            {estadoActual && (
              <button
                type="button"
                disabled={busyCode !== null}
                onClick={() => void aplicarEstado(null, null)}
                className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-[11px] font-semibold text-[#7a8793] hover:bg-[#eef2f5] hover:text-[#b8242c]"
                title="Quitar etiqueta de situación por radio"
              >
                {busyCode === 'CLEAR' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <X className="h-3 w-3" />
                )}
                <span>Quitar</span>
              </button>
            )}
          </div>

          {/* Nota rápida de radio + chips de hospital para ambulancias */}
          {editandoNota && (
            <div className="space-y-2 rounded-lg border border-[#dce3ea] bg-white p-2.5">
              {mostrarChipsHospital && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0f4c81] mr-1">
                    Destino rápido:
                  </span>
                  {HOSPITALES_RAPIDOS.map((h) => (
                    <button
                      key={h.codigo}
                      type="button"
                      disabled={busyCode !== null}
                      onClick={() => {
                        const txt = `Destino ${h.codigo} · Hosp. ${h.nombre}`;
                        setNotaTexto(txt);
                        void aplicarEstado(
                          estadoActual === 'ENTREGADO_HOSPITAL'
                            ? 'ENTREGADO_HOSPITAL'
                            : 'TRASLADO_HOSPITAL',
                          txt,
                        );
                      }}
                      className="rounded-md border border-[#cde0f5] bg-[#edf5fc] px-2 py-0.5 text-[10px] font-bold text-[#0f4c81] hover:bg-[#dcebfa]"
                    >
                      {h.codigo} {h.nombre}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={160}
                  value={notaTexto}
                  onChange={(e) => setNotaTexto(e.target.value)}
                  placeholder="Ej. Fuego contenido en bodega / Traslado a H-8 Hospital Militar…"
                  className="bcbm-input flex-1 text-xs"
                />
                <button
                  type="button"
                  disabled={busyCode !== null || (!estadoActual && !notaTexto.trim())}
                  onClick={() =>
                    void aplicarEstado(
                      estadoActual ?? (grupo === 'AMBULANCIA' ? 'EN_ESCENA' : 'SITUACION_CONTROLADA'),
                      notaTexto.trim() || null,
                    )
                  }
                  className="bcbm-btn bcbm-btn-primary text-xs py-1.5"
                >
                  Guardar nota
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

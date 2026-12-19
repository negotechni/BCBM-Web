'use client';

import { useState } from 'react';
import {
  Ambulance,
  ClipboardCheck,
  FileDown,
  Flame,
  Loader2,
  Printer,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  crearDatosAmbulancia,
  crearDatosIncendios,
  crearDatosOtrasEmergencias,
  FORMATO_ACTA_META,
  sugerirFormatoActa,
  type ActaAmbulanciaDatos,
  type ActaIncendiosDatos,
  type ActaOtrasEmergenciasDatos,
  type FormatoActaOficial,
} from '@/lib/domain/actas-oficiales';
import type { EmergenciaRow } from '@/lib/domain/types';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';
import { ActaAmbulanciaForm } from './actas/ActaAmbulanciaForm';
import { ActaIncendiosForm } from './actas/ActaIncendiosForm';
import { ActaOtrasForm } from './actas/ActaOtrasForm';

const FORMATOS_ORDEN: {
  id: FormatoActaOficial;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'AMBULANCIA_M20', icon: Ambulance },
  { id: 'AMBULANCIA_M19', icon: Ambulance },
  { id: 'INCENDIOS', icon: Flame },
  { id: 'OTRAS_EMERGENCIAS', icon: ShieldAlert },
];

export function ActaOficialPanel({
  acta,
  onSaved,
}: {
  acta: EmergenciaRow;
  onSaved: () => void;
}) {
  const formatoInicial = sugerirFormatoActa(acta);
  const [formato, setFormato] = useState<FormatoActaOficial>(formatoInicial);

  const [datosM20, setDatosM20] = useState<ActaAmbulanciaDatos>(() =>
    crearDatosAmbulancia(
      'AMBULANCIA_M20',
      acta,
      acta.acta_formato === 'AMBULANCIA_M20' ? acta.acta_datos : null,
    ),
  );
  const [datosM19, setDatosM19] = useState<ActaAmbulanciaDatos>(() =>
    crearDatosAmbulancia(
      'AMBULANCIA_M19',
      acta,
      acta.acta_formato === 'AMBULANCIA_M19' ? acta.acta_datos : null,
    ),
  );
  const [datosInc, setDatosInc] = useState<ActaIncendiosDatos>(() =>
    crearDatosIncendios(acta, acta.acta_formato === 'INCENDIOS' ? acta.acta_datos : null),
  );
  const [datosOtras, setDatosOtras] = useState<ActaOtrasEmergenciasDatos>(() =>
    crearDatosOtrasEmergencias(
      acta,
      acta.acta_formato === 'OTRAS_EMERGENCIAS' ? acta.acta_datos : null,
    ),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const unidadesDespachadas = (acta.salidas ?? []).map((s) => s.unidad_codigo);

  function obtenerDatosActivos(): Record<string, unknown> {
    if (formato === 'AMBULANCIA_M20') return datosM20 as unknown as Record<string, unknown>;
    if (formato === 'AMBULANCIA_M19') return datosM19 as unknown as Record<string, unknown>;
    if (formato === 'INCENDIOS') return datosInc as unknown as Record<string, unknown>;
    return datosOtras as unknown as Record<string, unknown>;
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>(`/api/emergencias/${acta.id}/datos-acta`, {
        method: 'POST',
        body: JSON.stringify({
          acta_formato: formato,
          acta_datos: obtenerDatosActivos(),
        }),
      });
      setOkMsg(`${res.mensaje} (${FORMATO_ACTA_META[formato].corto})`);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el acta oficial.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={guardar}
      className="rounded-xl border border-[#dce3e9] bg-white p-4 space-y-4 shadow-xs"
    >
      {/* Cabecera + botones PDF */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f3] pb-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff0f1] text-[#b8242c]">
            <ClipboardCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-[#20282f]">
              {FORMATO_ACTA_META[formato].titulo}
            </h3>
            <p className="text-[11px] text-[#697580]">
              {FORMATO_ACTA_META[formato].subtitulo}
            </p>
            {unidadesDespachadas.length > 0 && (
              <p className="mt-0.5 text-[11px] font-semibold text-[#651a21]">
                Unidades en esta emergencia: {unidadesDespachadas.join(', ')}
                {unidadesDespachadas.includes('M-20')
                  ? ' · Formato propio M-20 recomendado'
                  : unidadesDespachadas.includes('M-19')
                    ? ' · Formato propio M-19 recomendado'
                    : ''}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/emergencias/${acta.id}/acta-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="bcbm-btn bcbm-btn-secondary text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Ver / Imprimir PDF</span>
          </a>
          <a
            href={`/api/emergencias/${acta.id}/acta-pdf?download=1`}
            className="bcbm-btn bcbm-btn-primary text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Descargar PDF</span>
          </a>
        </div>
      </div>

      {/* Selector de las 4 actas oficiales BCBM */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#64727d]">
          Tipo de acta oficial a llenar para esta emergencia
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FORMATOS_ORDEN.map(({ id, icon: Icon }) => {
            const active = formato === id;
            const meta = FORMATO_ACTA_META[id];
            const esGuardado = acta.acta_formato === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFormato(id);
                  setError(null);
                  setOkMsg(null);
                }}
                className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#b8242c] bg-[#651a21] text-white shadow-xs'
                    : 'border-[#dce2e8] bg-[#fafbfc] text-[#34414c] hover:bg-[#edf1f4]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <Icon className={`h-4 w-4 ${active ? 'text-[#edc773]' : 'text-[#651a21]'}`} />
                  {esGuardado && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        active ? 'bg-white/20 text-white' : 'bg-[#eaf7ef] text-[#1c6b42]'
                      }`}
                    >
                      Guardada
                    </span>
                  )}
                </div>
                <span className="mt-1 text-xs font-bold leading-tight">{meta.corto}</span>
              </button>
            );
          })}
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {/* Formulario exacto del acta oficial seleccionada */}
      {formato === 'AMBULANCIA_M20' && (
        <ActaAmbulanciaForm formato="AMBULANCIA_M20" datos={datosM20} onChange={setDatosM20} />
      )}
      {formato === 'AMBULANCIA_M19' && (
        <ActaAmbulanciaForm formato="AMBULANCIA_M19" datos={datosM19} onChange={setDatosM19} />
      )}
      {formato === 'INCENDIOS' && <ActaIncendiosForm datos={datosInc} onChange={setDatosInc} />}
      {formato === 'OTRAS_EMERGENCIAS' && (
        <ActaOtrasForm datos={datosOtras} onChange={setDatosOtras} />
      )}

      {/* Botón guardar al pie */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0f3] pt-3">
        <span className="text-[11px] text-[#697580]">
          Fecha, No. Acta, Escuadra, Dirección, Solicitante y Horas de Salida/Llegada/Entrada se
          completan automáticamente desde la emergencia y el despacho.
        </span>
        <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary text-xs">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>Guardar {FORMATO_ACTA_META[formato].corto}</span>
        </button>
      </div>
    </form>
  );
}

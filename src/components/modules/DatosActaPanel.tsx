'use client';

import { useState } from 'react';
import { FileDown, Loader2, Save, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import type { EmergenciaRow } from '@/lib/domain/types';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

const INSTITUCIONES_SUGERIDAS = [
  'Policía Nacional',
  'Cruz Blanca',
  'SINAPRED',
  'ENATREL / DISNORTE-DISSUR',
  'Alcaldía de Managua',
  'MINSA',
];

export function DatosActaPanel({
  acta,
  onSaved,
}: {
  acta: EmergenciaRow;
  onSaved: () => void;
}) {
  const [afectadoNombre, setAfectadoNombre] = useState(acta.afectado_nombre ?? '');
  const [afectadoCedula, setAfectadoCedula] = useState(acta.afectado_cedula ?? '');
  const [atendidas, setAtendidas] = useState(String(acta.personas_atendidas ?? 0));
  const [lesionadas, setLesionadas] = useState(String(acta.personas_lesionadas ?? 0));
  const [evacuadas, setEvacuadas] = useState(String(acta.personas_evacuadas ?? 0));
  const [fallecidas, setFallecidas] = useState(String(acta.personas_fallecidas ?? 0));
  const [hospitalCodigo, setHospitalCodigo] = useState(acta.hospital_codigo ?? '');
  const [hospitalDetalle, setHospitalDetalle] = useState(acta.hospital_detalle ?? '');
  const [causaProbable, setCausaProbable] = useState(acta.causa_probable ?? '');
  const [danosEstimados, setDanosEstimados] = useState(acta.danos_estimados ?? '');
  const [instituciones, setInstituciones] = useState(acta.instituciones_apoyo ?? '');
  const [jefeTurno, setJefeTurno] = useState(acta.jefe_turno_nombre ?? '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  function agregarInstitucion(nombre: string) {
    const actuales = instituciones
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!actuales.includes(nombre)) {
      setInstituciones([...actuales, nombre].join(', '));
    }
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
          afectado_nombre: afectadoNombre,
          afectado_cedula: afectadoCedula,
          personas_atendidas: Number(atendidas || 0),
          personas_lesionadas: Number(lesionadas || 0),
          personas_evacuadas: Number(evacuadas || 0),
          personas_fallecidas: Number(fallecidas || 0),
          hospital_codigo: hospitalCodigo || null,
          hospital_detalle: hospitalDetalle || null,
          causa_probable: causaProbable || null,
          danos_estimados: danosEstimados || null,
          instituciones_apoyo: instituciones || null,
          jefe_turno_nombre: jefeTurno || null,
        }),
      });
      setOkMsg(res.mensaje);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los datos técnicos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={guardar}
      className="space-y-3.5 rounded-lg border border-[#e0e5e9] bg-[#fafbfc] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#20282f]">
          <ShieldCheck className="h-4 w-4 text-[#651a21]" />
          <span>Datos técnicos, legales y firmas del Acta Oficial</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/emergencias/${acta.id}/acta-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="bcbm-btn bcbm-btn-secondary text-xs"
          >
            <FileDown className="h-3.5 w-3.5 text-[#b8242c]" />
            <span>Vista previa Acta PDF</span>
          </a>
          <a
            href={`/api/emergencias/${acta.id}/acta-pdf?download=1`}
            className="bcbm-btn bcbm-btn-primary text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Descargar Acta PDF</span>
          </a>
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="da-afectado" className="bcbm-label">
            Propietario / Afectado
          </label>
          <input
            id="da-afectado"
            className="bcbm-input text-xs"
            maxLength={140}
            placeholder="Nombre completo del propietario o afectado"
            value={afectadoNombre}
            onChange={(e) => setAfectadoNombre(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-ced" className="bcbm-label">
            Cédula / Identificación
          </label>
          <input
            id="da-ced"
            className="bcbm-input text-xs"
            maxLength={30}
            placeholder="Ej. 001-150588-0001A"
            value={afectadoCedula}
            onChange={(e) => setAfectadoCedula(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-jefe" className="bcbm-label">
            Jefe de Turno (firma en Acta PDF)
          </label>
          <input
            id="da-jefe"
            className="bcbm-input text-xs"
            maxLength={120}
            placeholder="Rango y nombre completo"
            value={jefeTurno}
            onChange={(e) => setJefeTurno(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label htmlFor="da-aten" className="bcbm-label">
            Personas atendidas
          </label>
          <input
            id="da-aten"
            type="number"
            min={0}
            className="bcbm-input text-xs"
            value={atendidas}
            onChange={(e) => setAtendidas(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-les" className="bcbm-label">
            Lesionadas
          </label>
          <input
            id="da-les"
            type="number"
            min={0}
            className="bcbm-input text-xs"
            value={lesionadas}
            onChange={(e) => setLesionadas(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-evac" className="bcbm-label">
            Evacuadas
          </label>
          <input
            id="da-evac"
            type="number"
            min={0}
            className="bcbm-input text-xs"
            value={evacuadas}
            onChange={(e) => setEvacuadas(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-fall" className="bcbm-label">
            Fallecidas
          </label>
          <input
            id="da-fall"
            type="number"
            min={0}
            className="bcbm-input text-xs"
            value={fallecidas}
            onChange={(e) => setFallecidas(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="da-hosp" className="bcbm-label">
            Código Hospital / Disposición (H-1 a H-20)
          </label>
          <select
            id="da-hosp"
            className="bcbm-input text-xs"
            value={hospitalCodigo}
            onChange={(e) => setHospitalCodigo(e.target.value)}
          >
            <option value="">Sin traslado / No aplica</option>
            {HOSPITALES_MANAGUA.map((h) => (
              <option key={h.codigo} value={h.codigo}>
                {h.codigo} — {h.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="da-hdet" className="bcbm-label">
            Detalle clínica / sucursal (opcional, ej. H-10 o H-17)
          </label>
          <input
            id="da-hdet"
            className="bcbm-input text-xs"
            maxLength={140}
            placeholder="Nombre de clínica privada o sucursal Sermesa…"
            value={hospitalDetalle}
            onChange={(e) => setHospitalDetalle(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="da-causa" className="bcbm-label">
            Causa probable
          </label>
          <input
            id="da-causa"
            className="bcbm-input text-xs"
            maxLength={200}
            placeholder="Ej. Cortocircuito en panel eléctrico, fuga de cilindro GLP…"
            value={causaProbable}
            onChange={(e) => setCausaProbable(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="da-danos" className="bcbm-label">
            Daños materiales estimados
          </label>
          <input
            id="da-danos"
            className="bcbm-input text-xs"
            placeholder="Descripción breve de afectaciones estructurales o materiales"
            value={danosEstimados}
            onChange={(e) => setDanosEstimados(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label htmlFor="da-inst" className="bcbm-label">
          Instituciones de apoyo presentes
        </label>
        <input
          id="da-inst"
          className="bcbm-input text-xs"
          placeholder="Policía Nacional, Cruz Blanca, ENATREL…"
          value={instituciones}
          onChange={(e) => setInstituciones(e.target.value)}
        />
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {INSTITUCIONES_SUGERIDAS.map((inst) => (
            <button
              key={inst}
              type="button"
              onClick={() => agregarInstitucion(inst)}
              className="rounded-full border border-[#d8dfe5] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#465560] hover:border-[#b8242c] hover:text-[#b8242c]"
            >
              + {inst}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary text-xs">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>Guardar datos del acta</span>
        </button>
      </div>
    </form>
  );
}

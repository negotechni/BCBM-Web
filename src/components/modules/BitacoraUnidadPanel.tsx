'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Fuel,
  Gauge,
  Loader2,
  Plus,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { formatearFecha, formatearFechaHora } from '@/lib/domain/datetime';
import type { BitacoraUnidadRow, ChecklistItem, TipoBitacoraUnidad } from '@/lib/domain/types';
import { useCabinaRealtime } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

const TIPO_LABELS: Record<TipoBitacoraUnidad, string> = {
  CHECKLIST_DIARIO: 'Checklist pre-operativo',
  COMBUSTIBLE: 'Carga de combustible',
  MANTENIMIENTO: 'Mantenimiento vehicular',
  FALLA_MECANICA: 'Reporte de falla',
};

const CHECKLIST_BASE: ChecklistItem[] = [
  { item: 'Luces de emergencia y sirena operativas', ok: true },
  { item: 'Bomba contra incendios y presión verificadas', ok: true },
  { item: 'Nivel de aceite, refrigerante y frenos OK', ok: true },
  { item: 'Llantas y presión en buen estado', ok: true },
  { item: 'Radios de comunicación cargados y probados', ok: true },
  { item: 'Dotación y herramientas a bordo completas', ok: true },
];

export function BitacoraUnidadPanel({
  unidadId,
  unidadCodigo,
  puedeRegistrar,
}: {
  unidadId: number;
  unidadCodigo: string;
  puedeRegistrar: boolean;
}) {
  const [registros, setRegistros] = useState<BitacoraUnidadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);

  const [tipo, setTipo] = useState<TipoBitacoraUnidad>('CHECKLIST_DIARIO');
  const [km, setKm] = useState('');
  const [horasBomba, setHorasBomba] = useState('');
  const [litros, setLitros] = useState('');
  const [costo, setCosto] = useState('');
  const [aguaPct, setAguaPct] = useState('100');
  const [combPct, setCombPct] = useState('100');
  const [desc, setDesc] = useState('');
  const [proxFecha, setProxFecha] = useState('');
  const [proxKm, setProxKm] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(CHECKLIST_BASE);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ registros: BitacoraUnidadRow[] }>(
        `/api/unidades/bitacora?unidadId=${unidadId}`,
      );
      setRegistros(res.registros);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la bitácora vehicular.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, [unidadId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCabinaRealtime({
    tablas: ['bitacora_unidad'],
    onChange: () => void cargar(true),
  });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const resumenAuto =
        desc.trim() ||
        (tipo === 'CHECKLIST_DIARIO'
          ? `Inspección pre-operativa: ${checklist.filter((c) => c.ok).length}/${checklist.length} puntos conformes.`
          : '');
      const res = await apiFetch<{ mensaje: string }>('/api/unidades/bitacora', {
        method: 'POST',
        body: JSON.stringify({
          unidad_id: unidadId,
          tipo,
          kilometraje: km || null,
          horas_bomba: horasBomba || null,
          litros_combustible: tipo === 'COMBUSTIBLE' ? litros || null : null,
          costo_cordobas: tipo === 'COMBUSTIBLE' || tipo === 'MANTENIMIENTO' ? costo || null : null,
          nivel_agua_pct: tipo === 'CHECKLIST_DIARIO' ? Number(aguaPct) : null,
          nivel_combustible_pct: tipo === 'CHECKLIST_DIARIO' || tipo === 'COMBUSTIBLE' ? Number(combPct) : null,
          checklist_json: tipo === 'CHECKLIST_DIARIO' ? checklist : null,
          descripcion: resumenAuto,
          proximo_servicio_fecha: tipo === 'MANTENIMIENTO' ? proxFecha || null : null,
          proximo_servicio_km: tipo === 'MANTENIMIENTO' ? proxKm || null : null,
        }),
      });
      setOkMsg(res.mensaje);
      setDesc('');
      setLitros('');
      setCosto('');
      setProxFecha('');
      setProxKm('');
      setChecklist(CHECKLIST_BASE);
      setMostrarForm(false);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  }

  const ultimoKm = registros.find((r) => r.kilometraje !== null)?.kilometraje ?? null;
  const ultimoChecklist = registros.find((r) => r.tipo === 'CHECKLIST_DIARIO') ?? null;
  const ultimoMant = registros.find((r) => r.tipo === 'MANTENIMIENTO' && r.proximo_servicio_fecha) ?? null;

  return (
    <div className="space-y-3 border-t border-[#e7ebee] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#20282f]">
            Bitácora vehicular, combustible y checklist · {unidadCodigo}
          </h3>
          <p className="text-[11px] text-[#697580]">
            Kilometraje, horas de bomba, cargas de combustible, fallas mecánicas e inspección diaria.
          </p>
        </div>
        {puedeRegistrar && (
          <button
            type="button"
            onClick={() => setMostrarForm((v) => !v)}
            className="bcbm-btn bcbm-btn-primary text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{mostrarForm ? 'Ocultar formulario' : 'Registrar inspección / carga'}</span>
          </button>
        )}
      </div>

      {/* Indicadores rápidos del vehículo */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
        <div className="rounded-md border border-[#e5eaee] bg-[#fafbfc] p-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#697580]">
            <Gauge className="h-3.5 w-3.5 text-[#651a21]" /> Último odómetro
          </div>
          <div className="mt-1 font-display text-base font-bold text-[#20282f]">
            {ultimoKm !== null ? `${ultimoKm.toLocaleString('es-NI')} km` : 'Sin registro'}
          </div>
        </div>
        <div className="rounded-md border border-[#e5eaee] bg-[#fafbfc] p-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#697580]">
            <ClipboardCheck className="h-3.5 w-3.5 text-[#1f6b40]" /> Último checklist
          </div>
          <div className="mt-1 text-xs font-semibold text-[#20282f]">
            {ultimoChecklist
              ? `Agua ${ultimoChecklist.nivel_agua_pct ?? '—'}% · Comb. ${ultimoChecklist.nivel_combustible_pct ?? '—'}%`
              : 'Sin inspección'}
          </div>
          {ultimoChecklist && (
            <div className="text-[10px] text-[#697580]">
              {formatearFechaHora(ultimoChecklist.fecha_hora, '—', false)}
            </div>
          )}
        </div>
        <div className="rounded-md border border-[#e5eaee] bg-[#fafbfc] p-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#697580]">
            <Wrench className="h-3.5 w-3.5 text-[#a6791c]" /> Próximo servicio
          </div>
          <div className="mt-1 text-xs font-semibold text-[#20282f]">
            {ultimoMant?.proximo_servicio_fecha
              ? formatearFecha(ultimoMant.proximo_servicio_fecha)
              : 'Sin programar'}
          </div>
          {ultimoMant?.proximo_servicio_km && (
            <div className="text-[10px] text-[#697580]">
              o al llegar a {ultimoMant.proximo_servicio_km.toLocaleString('es-NI')} km
            </div>
          )}
        </div>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {mostrarForm && puedeRegistrar && (
        <form onSubmit={guardar} className="space-y-3 rounded-lg border border-[#dce3e9] bg-[#fafbfc] p-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="bu-tipo" className="bcbm-label">
                Tipo de registro *
              </label>
              <select
                id="bu-tipo"
                className="bcbm-input text-xs"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoBitacoraUnidad)}
              >
                <option value="CHECKLIST_DIARIO">Checklist pre-operativo diario</option>
                <option value="COMBUSTIBLE">Carga de combustible</option>
                <option value="MANTENIMIENTO">Mantenimiento preventivo/correctivo</option>
                <option value="FALLA_MECANICA">Reporte de falla mecánica</option>
              </select>
            </div>
            <div>
              <label htmlFor="bu-km" className="bcbm-label">
                Kilometraje actual
              </label>
              <input
                id="bu-km"
                type="number"
                step="0.1"
                min={0}
                className="bcbm-input text-xs"
                placeholder="Ej. 45820"
                value={km}
                onChange={(e) => setKm(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="bu-hb" className="bcbm-label">
                Horas de bomba
              </label>
              <input
                id="bu-hb"
                type="number"
                step="0.1"
                min={0}
                className="bcbm-input text-xs"
                placeholder="Ej. 312.5"
                value={horasBomba}
                onChange={(e) => setHorasBomba(e.target.value)}
              />
            </div>
          </div>

          {tipo === 'CHECKLIST_DIARIO' && (
            <div className="space-y-2.5 rounded-md border border-[#e5eaee] bg-white p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bu-agua" className="bcbm-label">
                    Nivel tanque de agua ({aguaPct}%)
                  </label>
                  <input
                    id="bu-agua"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={aguaPct}
                    onChange={(e) => setAguaPct(e.target.value)}
                    className="w-full accent-[#1f4d7a]"
                  />
                </div>
                <div>
                  <label htmlFor="bu-comb" className="bcbm-label">
                    Nivel combustible ({combPct}%)
                  </label>
                  <input
                    id="bu-comb"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={combPct}
                    onChange={(e) => setCombPct(e.target.value)}
                    className="w-full accent-[#b8242c]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {checklist.map((c, idx) => (
                  <label
                    key={c.item}
                    className="flex cursor-pointer items-center gap-2 rounded border border-[#edf0f3] px-2.5 py-1.5 text-xs hover:bg-[#f8fafc]"
                  >
                    <input
                      type="checkbox"
                      checked={c.ok}
                      className="h-3.5 w-3.5 accent-[#1f6b40]"
                      onChange={(e) =>
                        setChecklist((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, ok: e.target.checked } : row)),
                        )
                      }
                    />
                    <span className={c.ok ? 'text-[#20282f]' : 'font-semibold text-[#ab252d]'}>
                      {c.item}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {tipo === 'COMBUSTIBLE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="bu-lit" className="bcbm-label">
                  Litros / Galones cargados
                </label>
                <input
                  id="bu-lit"
                  type="number"
                  step="0.01"
                  min={0}
                  className="bcbm-input text-xs"
                  value={litros}
                  onChange={(e) => setLitros(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="bu-cos" className="bcbm-label">
                  Costo (C$)
                </label>
                <input
                  id="bu-cos"
                  type="number"
                  step="0.01"
                  min={0}
                  className="bcbm-input text-xs"
                  value={costo}
                  onChange={(e) => setCosto(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="bu-c2" className="bcbm-label">
                  Nivel final tanque ({combPct}%)
                </label>
                <input
                  id="bu-c2"
                  type="number"
                  min={0}
                  max={100}
                  className="bcbm-input text-xs"
                  value={combPct}
                  onChange={(e) => setCombPct(e.target.value)}
                />
              </div>
            </div>
          )}

          {tipo === 'MANTENIMIENTO' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="bu-cos2" className="bcbm-label">
                  Costo estimado (C$)
                </label>
                <input
                  id="bu-cos2"
                  type="number"
                  step="0.01"
                  min={0}
                  className="bcbm-input text-xs"
                  value={costo}
                  onChange={(e) => setCosto(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="bu-pf" className="bcbm-label">
                  Próximo servicio (fecha)
                </label>
                <input
                  id="bu-pf"
                  type="date"
                  className="bcbm-input text-xs"
                  value={proxFecha}
                  onChange={(e) => setProxFecha(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="bu-pkm" className="bcbm-label">
                  Próximo servicio (km)
                </label>
                <input
                  id="bu-pkm"
                  type="number"
                  step="1"
                  min={0}
                  className="bcbm-input text-xs"
                  value={proxKm}
                  onChange={(e) => setProxKm(e.target.value)}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="bu-desc" className="bcbm-label">
              Observaciones / Detalle {tipo === 'CHECKLIST_DIARIO' ? '(opcional si todo está OK)' : '*'}
            </label>
            <textarea
              id="bu-desc"
              rows={2}
              className="bcbm-input text-xs"
              placeholder="Ej. Cambio de aceite 15W-40, válvula de descarga con fuga leve, tanque lleno…"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              required={tipo !== 'CHECKLIST_DIARIO'}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrarForm(false)}
              className="bcbm-btn bcbm-btn-secondary text-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary text-xs">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Guardar en bitácora</span>
            </button>
          </div>
        </form>
      )}

      {/* Historial vehicular */}
      {loading ? (
        <div className="py-5 text-center text-xs text-[#697580]">
          <Loader2 className="mx-auto h-4 w-4 animate-spin text-[#b8242c]" />
        </div>
      ) : registros.length === 0 ? (
        <p className="text-xs text-[#697580]">
          Esta unidad aún no tiene registros de combustible, mantenimiento o checklist diario.
        </p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {registros.map((r) => (
            <div key={r.id} className="rounded-md border border-[#e5eaee] bg-white p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {r.tipo === 'FALLA_MECANICA' ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#b8242c]" />
                  ) : r.tipo === 'COMBUSTIBLE' ? (
                    <Fuel className="h-3.5 w-3.5 text-[#1f4d7a]" />
                  ) : r.tipo === 'CHECKLIST_DIARIO' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1f6b40]" />
                  ) : (
                    <Wrench className="h-3.5 w-3.5 text-[#a6791c]" />
                  )}
                  <Badge
                    label={TIPO_LABELS[r.tipo]}
                    tone={
                      r.tipo === 'FALLA_MECANICA'
                        ? 'danger'
                        : r.tipo === 'CHECKLIST_DIARIO'
                          ? 'ok'
                          : r.tipo === 'MANTENIMIENTO'
                            ? 'warning'
                            : 'neutral'
                    }
                  />
                </div>
                <span className="text-[11px] text-[#697580]">
                  {formatearFechaHora(r.fecha_hora, '—', false)} · {r.registrado_por_username}
                </span>
              </div>
              <p className="mt-1.5 text-[#20282f]">{r.descripcion}</p>
              <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#546470]">
                {r.kilometraje !== null && <span>Km: <strong>{r.kilometraje}</strong></span>}
                {r.horas_bomba !== null && <span>Bomba: <strong>{r.horas_bomba} h</strong></span>}
                {r.litros_combustible !== null && <span>Carga: <strong>{r.litros_combustible} L</strong></span>}
                {r.costo_cordobas !== null && <span>Costo: <strong>C$ {r.costo_cordobas.toFixed(2)}</strong></span>}
                {r.nivel_agua_pct !== null && <span>Agua: <strong>{r.nivel_agua_pct}%</strong></span>}
                {r.nivel_combustible_pct !== null && <span>Comb.: <strong>{r.nivel_combustible_pct}%</strong></span>}
              </div>
              {r.checklist_json && r.checklist_json.some((c) => !c.ok) && (
                <div className="mt-1.5 rounded bg-[#fff4f4] px-2 py-1 text-[11px] font-semibold text-[#ab252d]">
                  Puntos con novedad:{' '}
                  {r.checklist_json
                    .filter((c) => !c.ok)
                    .map((c) => c.item)
                    .join(' · ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { normalizarBusqueda } from '@/lib/domain/constants';
import { formatearFechaHora } from '@/lib/domain/datetime';
import type {
  CategoriaNovedad,
  ChecklistItem,
  LibroNovedadRow,
  PrioridadNovedad,
  RelevoTurnoRow,
} from '@/lib/domain/types';
import { useCabinaRealtime } from '@/lib/realtime/useCabinaRealtime';
import { Badge } from '@/components/ui/Badge';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

const CATEGORIA_LABELS: Record<CategoriaNovedad, string> = {
  LLAMADA_INFORMATIVA: 'Llamada informativa',
  FALSA_LLAMADA: 'Falsa llamada / Broma',
  PRUEBA_RADIO: 'Prueba de radio',
  HIDRANTE: 'Reporte de hidrante',
  NOVEDAD_ESTACION: 'Novedad de estación',
  OTRO: 'Otro',
};

const CHECKLIST_RELEVO_BASE: ChecklistItem[] = [
  { item: 'Radios base y portátiles probados y con carga completa', ok: true },
  { item: 'Unidades revisadas (agua, combustible y bombas operativas)', ok: true },
  { item: 'Actas abiertas y salidas activas informadas al turno entrante', ok: true },
  { item: 'Equipos de protección personal y herramientas verificados', ok: true },
  { item: 'Línea de emergencia y consola de cabina sin fallas', ok: true },
  { item: 'Instalaciones y parqueo en condiciones de apresto', ok: true },
];

interface NovedadesResponse {
  novedades: LibroNovedadRow[];
  relevos: RelevoTurnoRow[];
  contexto: {
    actasAbiertas: number;
    unidadesDisponibles: number;
    escuadraActiva: 'A' | 'B' | null;
  };
}

export function NovedadesView() {
  const [tab, setTab] = useState<'novedades' | 'relevos'>('novedades');
  const [data, setData] = useState<NovedadesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Filtros novedades
  const [filtroCat, setFiltroCat] = useState('');
  const [buscar, setBuscar] = useState('');

  // Form novedad
  const [nCat, setNCat] = useState<CategoriaNovedad>('LLAMADA_INFORMATIVA');
  const [nPrio, setNPrio] = useState<PrioridadNovedad>('NORMAL');
  const [nEsc, setNEsc] = useState<'' | 'A' | 'B'>('');
  const [nResumen, setNResumen] = useState('');
  const [nDetalle, setNDetalle] = useState('');

  // Form relevo
  const [rSaliente, setRSaliente] = useState<'A' | 'B'>('A');
  const [rEntrante, setREntrante] = useState<'A' | 'B'>('B');
  const [rEntrega, setREntrega] = useState('');
  const [rRecibe, setRRecibe] = useState('');
  const [rNovedades, setRNovedades] = useState('');
  const [rChecklist, setRChecklist] = useState<ChecklistItem[]>(CHECKLIST_RELEVO_BASE);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    setError(null);
    try {
      const qs = filtroCat ? `?categoria=${encodeURIComponent(filtroCat)}` : '';
      const res = await apiFetch<NovedadesResponse>(`/api/novedades${qs}`);
      setData(res);
      if (res.contexto.escuadraActiva) {
        setNEsc((prev) => prev || res.contexto.escuadraActiva || '');
        setRSaliente(res.contexto.escuadraActiva);
        setREntrante(res.contexto.escuadraActiva === 'A' ? 'B' : 'A');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el libro de novedades.');
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, [filtroCat]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCabinaRealtime({
    tablas: ['libro_novedad', 'relevo_turno'],
    onChange: () => void cargar(true),
  });

  async function registrarNovedad(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/novedades', {
        method: 'POST',
        body: JSON.stringify({
          modo: 'novedad',
          categoria: nCat,
          prioridad: nPrio,
          escuadra: nEsc || null,
          resumen: nResumen,
          detalle: nDetalle || null,
        }),
      });
      setNResumen('');
      setNDetalle('');
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la novedad.');
    } finally {
      setSaving(false);
    }
  }

  async function registrarRelevo(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch<{ mensaje: string }>('/api/novedades', {
        method: 'POST',
        body: JSON.stringify({
          modo: 'relevo',
          escuadra_saliente: rSaliente,
          escuadra_entrante: rEntrante,
          entrega_nombre: rEntrega,
          recibe_nombre: rRecibe,
          checklist_json: rChecklist,
          novedades: rNovedades || null,
        }),
      });
      setREntrega('');
      setRRecibe('');
      setRNovedades('');
      setRChecklist(CHECKLIST_RELEVO_BASE);
      setOkMsg(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el relevo de turno.');
    } finally {
      setSaving(false);
    }
  }

  const novedadesFiltradas = useMemo(() => {
    const q = normalizarBusqueda(buscar);
    const list = data?.novedades ?? [];
    if (!q) return list;
    return list.filter((n) =>
      normalizarBusqueda(`${n.resumen} ${n.detalle ?? ''} ${CATEGORIA_LABELS[n.categoria]} ${n.registrado_por_username}`).includes(q),
    );
  }, [buscar, data]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold tracking-wider text-[#a6232a]">OPERACIÓN DIARIA DE CABINA</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#20282f]">
            Libro de novedades y relevo de turno
          </h1>
          <p className="text-xs sm:text-sm text-[#697580]">
            Registra llamadas informativas, pruebas de radio, reportes de hidrantes y formaliza la
            entrega/recepción entre escuadras.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          disabled={loading}
          className="bcbm-btn bcbm-btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-[#e0e5e9] pb-2">
        <button
          type="button"
          onClick={() => setTab('novedades')}
          className={`bcbm-btn ${tab === 'novedades' ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'}`}
        >
          <BookOpen className="h-4 w-4" />
          <span>Libro de novedades ({data?.novedades.length ?? 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('relevos')}
          className={`bcbm-btn ${tab === 'relevos' ? 'bcbm-btn-primary' : 'bcbm-btn-secondary'}`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>Relevo de turno ({data?.relevos.length ?? 0})</span>
        </button>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {tab === 'novedades' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.45fr]">
          {/* Formulario nueva novedad */}
          <form onSubmit={registrarNovedad} className="bcbm-card h-fit space-y-3.5 p-5">
            <h2 className="font-display text-lg font-bold text-[#20282f]">Nueva anotación de cabina</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="nov-cat" className="bcbm-label">
                  Categoría *
                </label>
                <select
                  id="nov-cat"
                  className="bcbm-input"
                  value={nCat}
                  onChange={(e) => setNCat(e.target.value as CategoriaNovedad)}
                >
                  {Object.entries(CATEGORIA_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nov-prio" className="bcbm-label">
                  Prioridad
                </label>
                <select
                  id="nov-prio"
                  className="bcbm-input"
                  value={nPrio}
                  onChange={(e) => setNPrio(e.target.value as PrioridadNovedad)}
                >
                  <option value="NORMAL">Normal</option>
                  <option value="IMPORTANTE">Importante</option>
                  <option value="URGENTE">Urgente</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="nov-esc" className="bcbm-label">
                Escuadra en turno (opcional)
              </label>
              <select
                id="nov-esc"
                className="bcbm-input"
                value={nEsc}
                onChange={(e) => setNEsc(e.target.value as '' | 'A' | 'B')}
              >
                <option value="">Sin especificar</option>
                <option value="A">Escuadra A</option>
                <option value="B">Escuadra B</option>
              </select>
            </div>
            <div>
              <label htmlFor="nov-res" className="bcbm-label">
                Resumen *
              </label>
              <input
                id="nov-res"
                className="bcbm-input"
                maxLength={160}
                placeholder="Ej. Prueba de radio canal 1 sin novedad / Falsa llamada sector mercado…"
                value={nResumen}
                onChange={(e) => setNResumen(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="nov-det" className="bcbm-label">
                Detalle adicional
              </label>
              <textarea
                id="nov-det"
                rows={3}
                className="bcbm-input"
                placeholder="Detalles, número llamante, referencia de hidrante o instrucción recibida…"
                value={nDetalle}
                onChange={(e) => setNDetalle(e.target.value)}
              />
            </div>
            <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>Anotar en Libro de Novedades</span>
            </button>
          </form>

          {/* Listado */}
          <div className="bcbm-card space-y-3 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[200px]">
                <label htmlFor="nov-buscar" className="bcbm-label">
                  Buscar anotación
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#89949e]" />
                  <input
                    id="nov-buscar"
                    type="search"
                    className="bcbm-input pl-8"
                    placeholder="Texto, categoría o operador…"
                    value={buscar}
                    onChange={(e) => setBuscar(e.target.value)}
                  />
                </div>
              </div>
              <div className="w-full sm:w-48">
                <label htmlFor="nov-fcat" className="bcbm-label">
                  Categoría
                </label>
                <select
                  id="nov-fcat"
                  className="bcbm-input"
                  value={filtroCat}
                  onChange={(e) => setFiltroCat(e.target.value)}
                >
                  <option value="">Todas</option>
                  {Object.entries(CATEGORIA_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-[#697580]">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#b8242c]" />
              </div>
            ) : novedadesFiltradas.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#697580]">
                No hay anotaciones registradas para este filtro.
              </p>
            ) : (
              <div className="divide-y divide-[#edf0f3]">
                {novedadesFiltradas.map((n) => (
                  <div key={n.id} className="space-y-1 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          label={CATEGORIA_LABELS[n.categoria]}
                          tone={n.categoria === 'FALSA_LLAMADA' ? 'warning' : 'neutral'}
                        />
                        {n.prioridad !== 'NORMAL' && (
                          <Badge
                            label={n.prioridad}
                            tone={n.prioridad === 'URGENTE' ? 'danger' : 'warning'}
                          />
                        )}
                        {n.escuadra && (
                          <span className="text-[11px] font-semibold text-[#546470]">
                            Escuadra {n.escuadra}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#697580]">
                        {formatearFechaHora(n.fecha_hora, '—', false)} · {n.registrado_por_username}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#20282f]">{n.resumen}</div>
                    {n.detalle && <p className="text-xs text-[#546470] whitespace-pre-wrap">{n.detalle}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.05fr_1.35fr]">
          {/* Formulario relevo de turno */}
          <form onSubmit={registrarRelevo} className="bcbm-card h-fit space-y-3.5 p-5">
            <h2 className="font-display text-lg font-bold text-[#20282f]">
              Registrar entrega y recepción de turno
            </h2>
            <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#697580]">Actas abiertas actuales</div>
                <div className="font-display text-xl font-bold text-[#b8242c]">
                  {data?.contexto.actasAbiertas ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#697580]">Unidades disponibles</div>
                <div className="font-display text-xl font-bold text-[#1f6b40]">
                  {data?.contexto.unidadesDisponibles ?? 0}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rel-sal" className="bcbm-label">
                  Escuadra saliente *
                </label>
                <select
                  id="rel-sal"
                  className="bcbm-input"
                  value={rSaliente}
                  onChange={(e) => setRSaliente(e.target.value as 'A' | 'B')}
                >
                  <option value="A">Escuadra A</option>
                  <option value="B">Escuadra B</option>
                </select>
              </div>
              <div>
                <label htmlFor="rel-ent" className="bcbm-label">
                  Escuadra entrante *
                </label>
                <select
                  id="rel-ent"
                  className="bcbm-input"
                  value={rEntrante}
                  onChange={(e) => setREntrante(e.target.value as 'A' | 'B')}
                >
                  <option value="A">Escuadra A</option>
                  <option value="B">Escuadra B</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="rel-entrega" className="bcbm-label">
                  Entrega (rango y nombre) *
                </label>
                <input
                  id="rel-entrega"
                  className="bcbm-input"
                  placeholder="Quien entrega la guardia"
                  value={rEntrega}
                  onChange={(e) => setREntrega(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="rel-recibe" className="bcbm-label">
                  Recibe (rango y nombre) *
                </label>
                <input
                  id="rel-recibe"
                  className="bcbm-input"
                  placeholder="Quien recibe la guardia"
                  value={rRecibe}
                  onChange={(e) => setRRecibe(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="bcbm-label">Checklist de entrega</div>
              {rChecklist.map((c, idx) => (
                <label
                  key={c.item}
                  className="flex cursor-pointer items-center gap-2 rounded border border-[#edf0f3] px-2.5 py-1.5 text-xs hover:bg-[#f8fafc]"
                >
                  <input
                    type="checkbox"
                    checked={c.ok}
                    className="h-3.5 w-3.5 accent-[#1f6b40]"
                    onChange={(e) =>
                      setRChecklist((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, ok: e.target.checked } : row)),
                      )
                    }
                  />
                  <span>{c.item}</span>
                </label>
              ))}
            </div>

            <div>
              <label htmlFor="rel-nov" className="bcbm-label">
                Consignas / Novedades heredadas
              </label>
              <textarea
                id="rel-nov"
                rows={3}
                className="bcbm-input"
                placeholder="Pendientes del turno, unidades en taller, instrucciones de comandancia…"
                value={rNovedades}
                onChange={(e) => setRNovedades(e.target.value)}
              />
            </div>

            <button type="submit" disabled={saving} className="bcbm-btn bcbm-btn-primary w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>Formalizar relevo de turno</span>
            </button>
          </form>

          {/* Historial de relevos */}
          <div className="bcbm-card space-y-3 p-4">
            <h3 className="font-display text-lg font-bold text-[#20282f]">Historial de relevos</h3>
            {(data?.relevos ?? []).length === 0 ? (
              <p className="py-8 text-center text-sm text-[#697580]">
                Aún no se han registrado relevos de turno.
              </p>
            ) : (
              <div className="space-y-3">
                {(data?.relevos ?? []).map((r) => {
                  const conformes = r.checklist_json.filter((c) => c.ok).length;
                  return (
                    <div key={r.id} className="rounded-lg border border-[#e5eaee] bg-[#fafbfc] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge
                            label={`Escuadra ${r.escuadra_saliente} → Escuadra ${r.escuadra_entrante}`}
                            tone="ok"
                          />
                          <span className="font-semibold text-[#546470]">
                            Checklist {conformes}/{r.checklist_json.length}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#697580]">
                          {formatearFechaHora(r.fecha_hora, '—', false)} · {r.registrado_por_username}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2 text-[#20282f]">
                        <div><strong>Entrega:</strong> {r.entrega_nombre}</div>
                        <div><strong>Recibe:</strong> {r.recibe_nombre}</div>
                        <div><strong>Actas abiertas al relevo:</strong> {r.actas_abiertas}</div>
                        <div><strong>Unidades disponibles:</strong> {r.unidades_operativas}</div>
                      </div>
                      {r.novedades && (
                        <p className="mt-2 rounded bg-white p-2 text-[#42505b] border border-[#edf0f3]">
                          {r.novedades}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

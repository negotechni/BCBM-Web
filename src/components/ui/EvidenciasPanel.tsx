'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  FileText,
  ImageIcon,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { formatearFechaHora } from '@/lib/domain/datetime';
import type { EvidenciaRow } from '@/lib/domain/types';
import { FeedbackBanner } from '@/components/ui/FeedbackBanner';

function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function EvidenciasPanel({
  entidad,
  entidadId,
  puedeSubir,
}: {
  entidad: 'EMERGENCIA' | 'MANTENIMIENTO';
  entidadId: number;
  puedeSubir: boolean;
}) {
  const [lista, setLista] = useState<EvidenciaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [borrandoId, setBorrandoId] = useState<number | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const camRef = useRef<HTMLInputElement | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ evidencias: EvidenciaRow[] }>(
        `/api/evidencias?entidad=${entidad}&entidadId=${entidadId}`,
      );
      setLista(res.evidencias);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las evidencias.');
    } finally {
      setLoading(false);
    }
  }, [entidad, entidadId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function subirArchivoDirecto(file: File) {
    if (subiendo) return;
    setSubiendo(true);
    setError(null);
    setOkMsg(null);
    try {
      const fd = new FormData();
      fd.set('entidad', entidad);
      fd.set('entidadId', String(entidadId));
      fd.set('descripcion', descripcion.trim());
      fd.set('archivo', file);

      const res = await fetch('/api/evidencias', { method: 'POST', body: fd });
      const data = (await res.json()) as { mensaje?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'No se pudo subir la evidencia.');

      setDescripcion('');
      if (fileRef.current) fileRef.current.value = '';
      if (camRef.current) camRef.current.value = '';
      setOkMsg(data.mensaje || 'Evidencia adjuntada correctamente.');
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el archivo.');
    } finally {
      setSubiendo(false);
    }
  }

  async function subir(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('Selecciona una foto (JPG/PNG/WebP) o documento PDF.');
      return;
    }
    await subirArchivoDirecto(file);
  }

  async function eliminar(ev: EvidenciaRow) {
    if (borrandoId !== null) return;
    if (!window.confirm(`¿Eliminar la evidencia "${ev.nombre_archivo}"?`)) return;
    setBorrandoId(ev.id);
    setError(null);
    try {
      await apiFetch(`/api/evidencias/${ev.id}`, { method: 'DELETE' });
      setOkMsg('Evidencia eliminada.');
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la evidencia.');
    } finally {
      setBorrandoId(null);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-[#e0e5e9] bg-[#fafbfc] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[#20282f]">
          <Paperclip className="h-4 w-4 text-[#a6232a]" />
          <span>Evidencias adjuntas ({lista.length})</span>
        </div>
        <span className="text-[11px] text-[#697580]">
          Almacenamiento privado · JPG, PNG, WebP o PDF (máx. 10 MB)
        </span>
      </div>

      <FeedbackBanner tipo="error" mensaje={error} onClose={() => setError(null)} />
      <FeedbackBanner tipo="ok" mensaje={okMsg} onClose={() => setOkMsg(null)} />

      {puedeSubir && (
        <form onSubmit={subir} className="space-y-2 rounded-md border border-[#e5eaee] bg-white p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-5 flex items-center gap-2">
              <input
                ref={camRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void subirArchivoDirecto(f);
                }}
              />
              <button
                type="button"
                disabled={subiendo}
                onClick={() => camRef.current?.click()}
                className="bcbm-btn bcbm-btn-secondary shrink-0 text-xs py-1.5"
                title="Tomar foto directamente con la cámara del teléfono"
              >
                <Camera className="h-3.5 w-3.5 text-[#b8242c]" />
                <span>Cámara</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="block w-full min-w-0 text-xs text-[#42505b] file:mr-2 file:rounded file:border-0 file:bg-[#f2e4e6] file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-[#651a21] hover:file:bg-[#ebd4d7]"
              />
            </div>
            <div className="sm:col-span-5">
              <input
                type="text"
                maxLength={200}
                className="bcbm-input text-xs"
                placeholder="Descripción breve (ej. Daños fachada, escena, paciente…)"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 flex items-center">
              <button
                type="submit"
                disabled={subiendo}
                className="bcbm-btn bcbm-btn-primary w-full text-xs"
              >
                {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                <span>Subir</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-4 text-center text-xs text-[#697580]">
          <Loader2 className="mx-auto h-4 w-4 animate-spin text-[#b8242c]" />
        </div>
      ) : lista.length === 0 ? (
        <p className="text-xs text-[#697580]">No hay fotos ni documentos adjuntos todavía.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((ev) => {
            const esImg = ev.mime_type.startsWith('image/');
            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between overflow-hidden rounded-lg border border-[#dce3e9] bg-white"
              >
                {esImg && ev.signed_url ? (
                  <a
                    href={ev.signed_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block h-32 w-full bg-[#eef2f5] overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ev.signed_url}
                      alt={ev.descripcion || ev.nombre_archivo}
                      className="h-full w-full object-cover transition-transform hover:scale-105"
                    />
                  </a>
                ) : (
                  <div className="flex h-20 items-center justify-center bg-[#f5f7f9] text-[#651a21]">
                    {esImg ? <ImageIcon className="h-7 w-7" /> : <FileText className="h-7 w-7" />}
                  </div>
                )}
                <div className="space-y-1 p-2.5 text-xs">
                  <div className="truncate font-semibold text-[#20282f]" title={ev.nombre_archivo}>
                    {ev.nombre_archivo}
                  </div>
                  {ev.descripcion && (
                    <div className="line-clamp-2 text-[11px] text-[#546470]">{ev.descripcion}</div>
                  )}
                  <div className="text-[10px] text-[#7c8a96]">
                    {formatearTamano(ev.tamano_bytes)} · {ev.subido_por_username} ·{' '}
                    {formatearFechaHora(ev.subido_en, '—', false)}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {ev.signed_url ? (
                      <a
                        href={ev.signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1f4d7a] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Abrir</span>
                      </a>
                    ) : (
                      <span className="text-[10px] text-[#89949e]">Enlace no disponible</span>
                    )}
                    {puedeSubir && (
                      <button
                        type="button"
                        disabled={borrandoId === ev.id}
                        onClick={() => void eliminar(ev)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ab252d] hover:underline disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

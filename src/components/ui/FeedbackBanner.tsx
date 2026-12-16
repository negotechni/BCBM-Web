'use client';

import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function FeedbackBanner({
  tipo,
  mensaje,
  onClose,
}: {
  tipo: 'error' | 'ok' | 'info';
  mensaje: string | null;
  onClose?: () => void;
}) {
  if (!mensaje) return null;

  const styles =
    tipo === 'error'
      ? 'bg-[#fcebee] text-[#a32636] border-[#f2c5cc]'
      : tipo === 'ok'
        ? 'bg-[#eaf3ee] text-[#286846] border-[#c5e0d0]'
        : 'bg-[#edf3fa] text-[#335270] border-[#cddced]';

  const Icon = tipo === 'error' ? AlertCircle : tipo === 'ok' ? CheckCircle2 : Info;

  return (
    <div
      role={tipo === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 leading-relaxed">{mensaje}</p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Ocultar aviso"
          className="rounded p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

import { tonoEstadoGeneral } from '@/lib/domain/constants';

export type BadgeTone = 'ok' | 'danger' | 'warning' | 'info' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  ok: 'bg-[#eaf3ee] text-[#286846] border-[#c8e3d4]',
  danger: 'bg-[#fce5e7] text-[#b12c38] border-[#f4c2c7]',
  warning: 'bg-[#fff3d5] text-[#88661a] border-[#f0db9d]',
  info: 'bg-[#eaf2fd] text-[#1d4ed8] border-[#bfd7fa]',
  neutral: 'bg-[#edf0f5] text-[#586b81] border-[#d7dfe8]',
};

export function Badge({
  label,
  tone,
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const resolved = tone ?? tonoEstadoGeneral(label);
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold tracking-wide border whitespace-nowrap ${TONE_CLASSES[resolved]}`}
    >
      {label}
    </span>
  );
}

'use client';

import { ahoraManaguaIso, normalizarTimestamp } from '@/lib/domain/datetime';

/**
 * Selector de fecha y hora exacta (con segundos) en zona America/Managua.
 * Mantiene el formato YYYY-MM-DDTHH:mm:ss compatible con las validaciones del servidor.
 */
export function DateTimeInput({
  id,
  label,
  value,
  onChange,
  disabled,
  required,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const norm = normalizarTimestamp(value) || ahoraManaguaIso();
  const [fechaPart, horaPart = '00:00:00'] = norm.split('T');

  return (
    <div>
      <label htmlFor={`${id}-fecha`} className="bcbm-label">
        {label}
        {required ? ' *' : ''}
      </label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <input
          id={`${id}-fecha`}
          type="date"
          className="bcbm-input"
          value={fechaPart}
          disabled={disabled}
          required={required}
          onChange={(e) => onChange(`${e.target.value}T${horaPart.slice(0, 8)}`)}
        />
        <div className="flex items-center gap-1.5">
          <input
            id={`${id}-hora`}
            type="time"
            step={1}
            className="bcbm-input w-full sm:w-36"
            value={horaPart.slice(0, 8)}
            disabled={disabled}
            required={required}
            onChange={(e) => {
              const t = e.target.value.length === 5 ? `${e.target.value}:00` : e.target.value;
              onChange(`${fechaPart}T${t || '00:00:00'}`);
            }}
          />
          {!disabled && (
            <button
              type="button"
              onClick={() => onChange(ahoraManaguaIso())}
              className="bcbm-btn bcbm-btn-secondary px-2.5 text-xs"
              title="Establecer hora actual de Managua"
            >
              Ahora
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

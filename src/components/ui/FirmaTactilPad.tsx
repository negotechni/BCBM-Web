'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool } from 'lucide-react';

/**
 * Recuadro táctil de firma digital (dedo, lápiz o ratón) que exporta un PNG compacto
 * compatible con almacenamiento JSONB y estampado directo en el PDF oficial del acta.
 */
export function FirmaTactilPad({
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value?: string | null;
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [editando, setEditando] = useState(!value);
  const [tieneTrazo, setTieneTrazo] = useState(false);

  useEffect(() => {
    if (!value) {
      setEditando(true);
    }
  }, [value]);

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || !canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = '#141c24';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    hasStrokeRef.current = true;
    setTieneTrazo(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function finishStroke() {
    if (!drawingRef.current || !canvasRef.current) return;
    drawingRef.current = false;
    if (hasStrokeRef.current) {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      onChange(dataUrl);
    }
  }

  function limpiarCanvas() {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    hasStrokeRef.current = false;
    setTieneTrazo(false);
    onChange(null);
    setEditando(true);
  }

  return (
    <div className="rounded-lg border border-[#d8dfe5] bg-[#fafbfc] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#20282f]">
            <PenTool className="h-3.5 w-3.5 text-[#651a21]" />
            <span>{label}</span>
            {value && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#eaf7ef] px-1.5 py-0.5 text-[10px] font-bold text-[#1f6b40]">
                <Check className="h-2.5 w-2.5" />
                Capturada
              </span>
            )}
          </div>
          {hint && <p className="text-[10px] text-[#697580]">{hint}</p>}
        </div>
        {!disabled && (
          <div className="flex items-center gap-1">
            {value && !editando && (
              <button
                type="button"
                onClick={() => {
                  setEditando(true);
                  hasStrokeRef.current = false;
                  setTieneTrazo(false);
                }}
                className="rounded border border-[#d8dfe5] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#34414c] hover:bg-[#edf1f4]"
              >
                Volver a firmar
              </button>
            )}
            {(value || tieneTrazo) && (
              <button
                type="button"
                onClick={limpiarCanvas}
                className="inline-flex items-center gap-1 rounded border border-[#f2c6c9] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#b8242c] hover:bg-[#fdf2f3]"
              >
                <Eraser className="h-3 w-3" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        )}
      </div>

      {value && !editando ? (
        <div className="flex h-[110px] items-center justify-center rounded-md border border-[#e0e6ec] bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={label}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-md border border-dashed border-[#b9c4cf] bg-white">
          <canvas
            ref={canvasRef}
            width={440}
            height={130}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`block h-[118px] w-full touch-none ${
              disabled ? 'cursor-not-allowed opacity-60' : 'cursor-crosshair'
            }`}
          />
          {!tieneTrazo && !value && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-[#9aa5b1]">
              Firma aquí con el dedo o puntero
            </div>
          )}
          <div className="pointer-events-none absolute bottom-4 left-6 right-6 border-b border-dashed border-[#d8dfe5]" />
        </div>
      )}
    </div>
  );
}

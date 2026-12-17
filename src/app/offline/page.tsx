'use client';

import Image from 'next/image';
import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#f3f5f7] p-4 sm:p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
      <div className="w-full max-w-md rounded-2xl border border-[#e0e5e9] bg-white p-6 sm:p-8 shadow-sm">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-[#e0e5e9] bg-white p-2 shadow-sm">
          <Image
            src="/images/logo-bcbm.png"
            alt="BCBM"
            width={64}
            height={64}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#fce8e9] px-3 py-1 text-xs font-bold text-[#a31d25]">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Sin conexión a internet</span>
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold text-[#20282f]">
          Cabina temporalmente sin enlace
        </h1>
        <p className="mt-2 text-sm text-[#546470]">
          No se pudo conectar con el servidor de <strong>BCBM Systems</strong>. Cualquier borrador de
          emergencia o despacho que estabas escribiendo permanece protegido en este dispositivo.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="bcbm-btn bcbm-btn-primary mt-6 w-full"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Reintentar conexión</span>
        </button>
      </div>
    </div>
  );
}

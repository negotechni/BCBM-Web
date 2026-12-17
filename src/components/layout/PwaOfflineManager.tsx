'use client';

import { useEffect, useState } from 'react';
import { Download, Wifi, WifiOff } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Registra el Service Worker PWA, expone botón de instalación en escritorio/móvil
 * y muestra un banner inmediato si la cabina pierde conexión a internet.
 */
export function PwaInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!deferredPrompt || installed) return null;

  async function instalar() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  }

  return (
    <button
      type="button"
      onClick={() => void instalar()}
      title="Instalar BCBM Cabina como aplicación de escritorio o móvil"
      className="bcbm-btn bcbm-btn-secondary px-2 py-1 text-xs"
    >
      <Download className="h-3.5 w-3.5 text-[#651a21]" />
      <span className="hidden xl:inline">Instalar app</span>
    </button>
  );
}

export function NetworkStatusBanner() {
  const [online, setOnline] = useState(true);
  const [recienReconectado, setRecienReconectado] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    const goOffline = () => {
      setOnline(false);
      setRecienReconectado(false);
    };
    const goOnline = () => {
      setOnline(true);
      setRecienReconectado(true);
      window.setTimeout(() => setRecienReconectado(false), 4500);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (online && !recienReconectado) return null;

  if (!online) {
    return (
      <div
        role="alert"
        className="no-print flex items-center justify-center gap-2 bg-[#9d1b23] px-4 py-2 text-center text-xs font-semibold text-white"
      >
        <WifiOff className="h-4 w-4 shrink-0" />
        <span>
          Sin conexión a internet — Tus borradores de emergencia y despacho se guardan localmente en
          este equipo hasta recuperar la señal.
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="no-print flex items-center justify-center gap-2 bg-[#1f6b40] px-4 py-1.5 text-center text-xs font-semibold text-white"
    >
      <Wifi className="h-4 w-4 shrink-0" />
      <span>Conexión restablecida · Sincronizando cabina automáticamente.</span>
    </div>
  );
}

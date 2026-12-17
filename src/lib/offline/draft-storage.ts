/**
 * Almacenamiento local seguro de borradores de formularios de cabina (Emergencias y Despacho)
 * para evitar pérdida de datos si falla la red o se recarga el navegador durante una llamada.
 */

const TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

interface DraftEnvelope<T> {
  savedAt: number;
  data: T;
}

export function guardarBorrador<T>(clave: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: DraftEnvelope<T> = { savedAt: Date.now(), data };
    window.localStorage.setItem(clave, JSON.stringify(payload));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function leerBorrador<T>(clave: string, nowMs: number = Date.now()): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(clave);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== 'number' || nowMs - parsed.savedAt > TTL_MS) {
      window.localStorage.removeItem(clave);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function limpiarBorrador(clave: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(clave);
  } catch {
    // noop
  }
}

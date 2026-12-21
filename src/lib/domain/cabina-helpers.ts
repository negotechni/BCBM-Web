import { normalizarTimestamp } from './datetime';
import { PRIORIDAD_LABELS } from './constants';
import type { PrioridadEmergencia } from './types';

/**
 * Convierte un timestamp sin zona horaria guardado en America/Managua (UTC-6 fijo)
 * a milisegundos Epoch UTC para calcular cronómetros exactos sin depender de la zona
 * horaria local del navegador del operador.
 */
export function managuaTimestampToEpochMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const norm = normalizarTimestamp(raw);
  const [datePart, timePart = '00:00:00'] = norm.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss] = timePart.split(':').map(Number);
  if (!y || !m || !d) return null;
  // America/Managua es UTC-6 permanente -> sumar 6 horas para obtener UTC real
  return Date.UTC(y, m - 1, d, (hh || 0) + 6, mm || 0, ss || 0);
}

/** Segundos transcurridos desde un timestamp de Managua hasta `ahoraMs` (mínimo 0). */
export function segundosDesdeManagua(
  raw: string | null | undefined,
  ahoraMs: number = Date.now(),
): number {
  const start = managuaTimestampToEpochMs(raw);
  if (start === null) return 0;
  return Math.max(0, Math.floor((ahoraMs - start) / 1000));
}

/** Segundos entre dos timestamps de Managua (fin - inicio, mínimo 0). */
export function segundosEntreManagua(
  inicioRaw: string | null | undefined,
  finRaw: string | null | undefined,
): number | null {
  const start = managuaTimestampToEpochMs(inicioRaw);
  const end = managuaTimestampToEpochMs(finRaw);
  if (start === null || end === null) return null;
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** Formatea segundos a MM:SS o HH:MM:SS para cronómetros de cabina. */
export function formatearCronometro(totalSegundos: number): string {
  const s = Math.max(0, Math.floor(totalSegundos));
  const horas = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const segs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (horas > 0) {
    return `${pad(horas)}:${pad(mins)}:${pad(segs)}`;
  }
  return `${pad(mins)}:${pad(segs)}`;
}

/** Evalúa severidad visual de demora en ruta / escena para una salida activa. */
export function nivelAlertaCronometro(params: {
  enEscena: boolean;
  segundos: number;
  esOtroServicio?: boolean;
}): { nivel: 'normal' | 'warning' | 'danger'; etiqueta: string | null } {
  const mins = Math.floor(params.segundos / 60);
  if (params.esOtroServicio) {
    if (mins >= 180) return { nivel: 'danger', etiqueta: 'Más de 3 h fuera' };
    if (mins >= 90) return { nivel: 'warning', etiqueta: 'Servicio prolongado' };
    return { nivel: 'normal', etiqueta: null };
  }
  if (!params.enEscena) {
    // En ruta sin reportar llegada
    if (mins >= 25) return { nivel: 'danger', etiqueta: 'Demora en ruta' };
    if (mins >= 15) return { nivel: 'warning', etiqueta: 'Verificar llegada' };
    return { nivel: 'normal', etiqueta: null };
  }
  // En escena sin reportar retorno
  if (mins >= 120) return { nivel: 'danger', etiqueta: 'Escena prolongada' };
  if (mins >= 60) return { nivel: 'warning', etiqueta: 'Más de 1 h en lugar' };
  return { nivel: 'normal', etiqueta: null };
}

/** Genera URL directa de Google Maps para navegación */
export function urlGoogleMaps(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`;
}

/** Genera URL directa de Waze para navegación */
export function urlWaze(lat: number, lon: number): string {
  return `https://waze.com/ul?ll=${encodeURIComponent(`${lat},${lon}`)}&navigate=yes`;
}

/** Genera URL directa de Google Street View 360° en la coordenada indicada */
export function urlStreetView(lat: number, lon: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`;
}

/** Genera URL alternativa abierta de vista de calle 360° en Mapillary */
export function urlMapillary(lat: number, lon: number): string {
  return `https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=17`;
}

/** Construye una referencia nicaragüense estándar a partir de punto, cuadras y rumbo */
export function construirReferenciaNicaragua(params: {
  puntoReferencia: string;
  cuadras?: string;
  rumbo?: string;
  complemento?: string;
}): string {
  const punto = params.puntoReferencia.trim();
  if (!punto) return '';
  const partes = [punto];
  const cuadras = (params.cuadras ?? '').trim();
  const rumbo = (params.rumbo ?? '').trim();
  if (cuadras && rumbo) {
    partes.push(`${cuadras} ${rumbo}`);
  } else if (rumbo) {
    partes.push(rumbo);
  }
  const comp = (params.complemento ?? '').trim();
  if (comp) partes.push(comp);
  return partes.join(', ');
}

/** Genera texto limpio y listo para pegar en WhatsApp / radio operativa */
export function textoFichaWhatsapp(params: {
  acta: string;
  tipo: string;
  prioridad?: PrioridadEmergencia | null;
  direccion?: string | null;
  escuadra?: string | null;
  unidades?: string[];
  latitud?: number | null;
  longitud?: number | null;
}): string {
  const lineas = [
    `*BCBM CABINA — ${params.acta}*`,
    `Tipo: ${params.tipo}${params.prioridad ? ` · Prioridad: ${PRIORIDAD_LABELS[params.prioridad]}` : ''}`,
    `Dirección: ${params.direccion?.trim() || 'Sin dirección especificada'}`,
  ];
  if (params.escuadra) {
    lineas.push(`Escuadra: ${params.escuadra}`);
  }
  if (params.unidades && params.unidades.length > 0) {
    lineas.push(`Unidades: ${params.unidades.join(', ')}`);
  }
  if (params.latitud !== null && params.latitud !== undefined && params.longitud !== null && params.longitud !== undefined) {
    lineas.push(`Google Maps: ${urlGoogleMaps(params.latitud, params.longitud)}`);
    lineas.push(`Waze: ${urlWaze(params.latitud, params.longitud)}`);
  }
  return lineas.join('\n');
}

/** Genera enlace directo wa.me con ficha prellenada para enviar por WhatsApp en 1 clic */
export function urlWhatsappCompartir(texto: string, telefono?: string | null): string {
  const limpio = (telefono ?? '').replace(/[^\d]/g, '');
  const base = limpio ? `https://wa.me/${limpio}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(texto)}`;
}

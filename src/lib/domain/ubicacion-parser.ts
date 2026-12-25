export interface CoordenadaResuelta {
  latitud: number;
  longitud: number;
  fuente: string;
  enNicaragua: boolean;
}

const HOSTS_MAPA_PERMITIDOS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'g.co',
  'maps.google.com',
  'www.google.com',
  'google.com',
  'waze.com',
  'www.waze.com',
  'ul.waze.com',
  'maps.apple.com',
]);

export function estaEnNicaragua(lat: number, lon: number): boolean {
  return lat >= 10.5 && lat <= 15.3 && lon >= -88.0 && lon <= -82.5;
}

function validarPar(lat: number, lon: number): { lat: number; lon: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
  };
}

export function extraerUrlDeTexto(texto: string): string | null {
  const m = texto.match(/https?:\/\/[^\s"'<>]+/i);
  if (!m) return null;
  return m[0].replace(/[),.;]+$/, '');
}

export function esHostMapaPermitido(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return HOSTS_MAPA_PERMITIDOS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function parseDms(texto: string): { lat: number; lon: number } | null {
  // Ej: 12°08'11.0"N 86°15'05.0"W  (también acepta O para Oeste)
  const re =
    /(\d{1,2})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NS])[\s,;]+(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([EWO])/i;
  const m = texto.match(re);
  if (!m) return null;
  let lat = Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600;
  let lon = Number(m[5]) + Number(m[6]) / 60 + Number(m[7]) / 3600;
  if (m[4].toUpperCase() === 'S') lat = -lat;
  if (m[8].toUpperCase() === 'W' || m[8].toUpperCase() === 'O') lon = -lon;
  return validarPar(lat, lon);
}

/**
 * Extrae coordenadas (latitud, longitud) de enlaces compartidos por WhatsApp,
 * Google Maps, Waze, Apple Maps o coordenadas escritas manualmente.
 */
export function parsearCoordenadasTexto(raw: string): CoordenadaResuelta | null {
  const texto = (raw || '').trim();
  if (!texto) return null;

  let decodificado = texto;
  try {
    decodificado = decodeURIComponent(texto);
  } catch {
    // mantener texto original si trae % incompleto
  }

  // 1. Pin exacto en URLs largas de Google Maps: !3d12.136389!4d-86.251389
  const pinMatch = decodificado.match(/!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/);
  if (pinMatch) {
    const par = validarPar(Number(pinMatch[1]), Number(pinMatch[2]));
    if (par) {
      return {
        latitud: par.lat,
        longitud: par.lon,
        fuente: 'Enlace Google Maps (pin exacto)',
        enNicaragua: estaEnNicaragua(par.lat, par.lon),
      };
    }
  }

  // 2. Parámetros estándar de WhatsApp / Google Maps / Waze / Apple Maps
  const urlEncontrada = extraerUrlDeTexto(texto);
  if (urlEncontrada) {
    try {
      const u = new URL(urlEncontrada);
      const host = u.hostname.toLowerCase();
      const paramKeys = ['q', 'query', 'll', 'to', 'center', 'destination', 'sll', 'daddr', 'loc'];
      for (const k of paramKeys) {
        const val = u.searchParams.get(k);
        if (!val) continue;
        // Waze usa a veces to=ll.12.136,-86.251
        const limpio = val.replace(/^ll\./i, '').replace(/^loc:/i, '');
        const m = limpio.match(/(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{1,3}\.\d{3,})/);
        if (m) {
          const par = validarPar(Number(m[1]), Number(m[2]));
          if (par) {
            const fuente = host.includes('waze')
              ? 'Enlace Waze'
              : host.includes('apple')
                ? 'Enlace Apple Maps'
                : 'Enlace WhatsApp / Google Maps';
            return {
              latitud: par.lat,
              longitud: par.lon,
              fuente,
              enNicaragua: estaEnNicaragua(par.lat, par.lon),
            };
          }
        }
      }
    } catch {
      // continuar con patrones generales
    }
  }

  // 3. Formato Google Maps /@12.136389,-86.251389,17z
  const atMatch = decodificado.match(/@(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
  if (atMatch) {
    const par = validarPar(Number(atMatch[1]), Number(atMatch[2]));
    if (par) {
      return {
        latitud: par.lat,
        longitud: par.lon,
        fuente: 'Enlace Google Maps',
        enNicaragua: estaEnNicaragua(par.lat, par.lon),
      };
    }
  }

  // 4. Coordenadas en grados/minutos/segundos (DMS)
  const dms = parseDms(decodificado);
  if (dms) {
    return {
      latitud: dms.lat,
      longitud: dms.lon,
      fuente: 'Coordenadas DMS',
      enNicaragua: estaEnNicaragua(dms.lat, dms.lon),
    };
  }

  // 5. Par decimal directo en texto (ej. "12.136389, -86.251389" o "12.136389 -86.251389")
  const decMatch = decodificado.match(
    /(?:^|[^\d.-])(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{1,3}\.\d{3,})(?:$|[^\d.])/,
  );
  if (decMatch) {
    const par = validarPar(Number(decMatch[1]), Number(decMatch[2]));
    if (par) {
      return {
        latitud: par.lat,
        longitud: par.lon,
        fuente: 'Coordenadas pegadas',
        enNicaragua: estaEnNicaragua(par.lat, par.lon),
      };
    }
  }

  return null;
}

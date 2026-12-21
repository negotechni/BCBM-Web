import type { ResumenRutaGps, UnidadUbicacionPunto } from './types';

export function haversineMetros(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseLocalMs(ts: string): number {
  const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return Date.parse(ts) || 0;
  return Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] ?? '0'),
  );
}

/**
 * Calcula métricas resumidas de un recorrido GPS ordenado cronológicamente.
 * Descarta micro-desplazamientos menores a 8 metros para evitar deriva GPS en reposo.
 */
export function calcularResumenRuta(puntos: UnidadUbicacionPunto[]): ResumenRutaGps {
  if (puntos.length === 0) {
    return {
      totalPuntos: 0,
      distanciaKm: 0,
      velocidadMaxKmh: 0,
      velocidadPromKmh: 0,
      duracionSegundos: 0,
      inicioEn: null,
      finEn: null,
    };
  }

  let distMetros = 0;
  let velMax = 0;
  let velSuma = 0;
  let velCount = 0;

  for (let i = 0; i < puntos.length; i++) {
    const p = puntos[i];
    if (p.velocidad_kmh !== null && p.velocidad_kmh >= 0) {
      if (p.velocidad_kmh > velMax) velMax = p.velocidad_kmh;
      if (p.velocidad_kmh >= 1) {
        velSuma += p.velocidad_kmh;
        velCount++;
      }
    }
    if (i > 0) {
      const prev = puntos[i - 1];
      const d = haversineMetros(prev.latitud, prev.longitud, p.latitud, p.longitud);
      if (d >= 8) {
        distMetros += d;
      }
    }
  }

  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  const duracionSegundos = Math.max(
    0,
    Math.round((parseLocalMs(ultimo.registrado_en) - parseLocalMs(primero.registrado_en)) / 1000),
  );

  return {
    totalPuntos: puntos.length,
    distanciaKm: Number((distMetros / 1000).toFixed(2)),
    velocidadMaxKmh: Number(velMax.toFixed(1)),
    velocidadPromKmh: velCount > 0 ? Number((velSuma / velCount).toFixed(1)) : 0,
    duracionSegundos,
    inicioEn: primero.registrado_en,
    finEn: ultimo.registrado_en,
  };
}

export function formatearDuracionRuta(segundos: number): string {
  if (segundos < 60) return `${segundos} s`;
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

export function generarCsvRuta(codigoUnidad: string, puntos: UnidadUbicacionPunto[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = [
    'Unidad',
    'Fecha y hora (Managua)',
    'Latitud',
    'Longitud',
    'Velocidad (km/h)',
    'Rumbo (°)',
    'Precisión (m)',
    'Batería (%)',
    'Fuente',
    'ID Salida',
  ];
  const lines = [
    header.map(esc).join(','),
    ...puntos.map((p) =>
      [
        codigoUnidad,
        p.registrado_en,
        p.latitud,
        p.longitud,
        p.velocidad_kmh ?? '',
        p.rumbo ?? '',
        p.precision_m ?? '',
        p.bateria_pct ?? '',
        p.fuente,
        p.salida_id ?? '',
      ]
        .map(esc)
        .join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

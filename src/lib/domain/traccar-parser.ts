export interface TraccarPingParsed {
  deviceId: string;
  latitud: number;
  longitud: number;
  velocidadKmh: number | null;
  rumbo: number | null;
  precisionM: number | null;
  bateriaPct: number | null;
}

/**
 * Normaliza un identificador de unidad para emparejar "M-19", "m19", "M 19", etc.
 */
export function normalizarCodigoUnidad(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parsea parámetros clásicos del protocolo OsmAnd (usado por Traccar Client Android/iOS):
 * ?id=M-19&lat=12.1508&lon=-86.284&speed=15&bearing=180&accuracy=8.5&batt=84
 * Nota: en OsmAnd `speed` viene en nudos (knots) -> se convierte a km/h (x 1.852).
 */
export function parseTraccarParams(params: URLSearchParams): TraccarPingParsed | null {
  const deviceId = (params.get('id') || params.get('deviceid') || params.get('device_id') || '').trim();
  const lat = numOrNull(params.get('lat') ?? params.get('latitude'));
  const lon = numOrNull(params.get('lon') ?? params.get('lng') ?? params.get('longitude'));

  if (!deviceId || lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const speedKnots = numOrNull(params.get('speed'));
  const velocidadKmh =
    speedKnots !== null && speedKnots >= 0 ? Number((speedKnots * 1.852).toFixed(1)) : null;

  const bearing = numOrNull(params.get('bearing') ?? params.get('heading') ?? params.get('course'));
  const rumbo = bearing !== null && bearing >= 0 && bearing <= 360 ? Number(bearing.toFixed(1)) : null;

  const acc = numOrNull(params.get('accuracy'));
  const precisionM = acc !== null && acc >= 0 ? Number(acc.toFixed(1)) : null;

  const battRaw = numOrNull(params.get('batt') ?? params.get('battery'));
  const bateriaPct =
    battRaw !== null
      ? Math.min(100, Math.max(0, Math.round(battRaw <= 1 && battRaw > 0 ? battRaw * 100 : battRaw)))
      : null;

  return {
    deviceId,
    latitud: Number(lat.toFixed(6)),
    longitud: Number(lon.toFixed(6)),
    velocidadKmh,
    rumbo,
    precisionM,
    bateriaPct,
  };
}

/**
 * Parsea el payload JSON de Traccar Client moderno (v9+):
 * { device_id: "M-19", location: { coords: { latitude, longitude, speed (m/s), heading, accuracy }, battery: { level (0..1) } } }
 */
export function parseTraccarJson(body: unknown, fallbackDeviceId = ''): TraccarPingParsed | null {
  if (!body || typeof body !== 'object') return null;
  const obj = body as Record<string, unknown>;
  const loc = (obj.location && typeof obj.location === 'object' ? obj.location : obj) as Record<
    string,
    unknown
  >;
  const coords = (loc.coords && typeof loc.coords === 'object' ? loc.coords : loc) as Record<
    string,
    unknown
  >;
  const battery = (loc.battery && typeof loc.battery === 'object' ? loc.battery : null) as Record<
    string,
    unknown
  > | null;

  const deviceId = String(
    obj.device_id ?? obj.id ?? obj.deviceId ?? loc.device_id ?? fallbackDeviceId ?? '',
  ).trim();
  const lat = numOrNull(coords.latitude ?? coords.lat);
  const lon = numOrNull(coords.longitude ?? coords.lon ?? coords.lng);

  if (!deviceId || lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  // En JSON moderno de Traccar Client `speed` viene en m/s (puede ser -1 si no disponible)
  const speedMs = numOrNull(coords.speed);
  const velocidadKmh =
    speedMs !== null && speedMs >= 0 ? Number((speedMs * 3.6).toFixed(1)) : null;

  const heading = numOrNull(coords.heading ?? coords.bearing);
  const rumbo = heading !== null && heading >= 0 && heading <= 360 ? Number(heading.toFixed(1)) : null;

  const acc = numOrNull(coords.accuracy);
  const precisionM = acc !== null && acc >= 0 ? Number(acc.toFixed(1)) : null;

  const battRaw = numOrNull(battery?.level ?? obj.batt ?? obj.battery);
  const bateriaPct =
    battRaw !== null && battRaw >= 0
      ? Math.min(100, Math.max(0, Math.round(battRaw <= 1 ? battRaw * 100 : battRaw)))
      : null;

  return {
    deviceId,
    latitud: Number(lat.toFixed(6)),
    longitud: Number(lon.toFixed(6)),
    velocidadKmh,
    rumbo,
    precisionM,
    bateriaPct,
  };
}

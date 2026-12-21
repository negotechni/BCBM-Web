import { describe, expect, it } from 'vitest';
import {
  normalizarCodigoUnidad,
  parseTraccarJson,
  parseTraccarParams,
} from '@/lib/domain/traccar-parser';

describe('Parser GPS Traccar Client (Opción B)', () => {
  it('normaliza códigos de unidad tolerando minúsculas, guiones y espacios', () => {
    expect(normalizarCodigoUnidad('M-19')).toBe('M19');
    expect(normalizarCodigoUnidad(' m 19 ')).toBe('M19');
    expect(normalizarCodigoUnidad('m20')).toBe('M20');
  });

  it('parsea protocolo clásico OsmAnd (query params) convirtiendo nudos a km/h', () => {
    const qs = new URLSearchParams(
      'id=M-19&lat=12.150787&lon=-86.283996&speed=20&bearing=180&accuracy=8.5&batt=87',
    );
    const parsed = parseTraccarParams(qs);
    expect(parsed).toEqual({
      deviceId: 'M-19',
      latitud: 12.150787,
      longitud: -86.283996,
      velocidadKmh: 37,
      rumbo: 180,
      precisionM: 8.5,
      bateriaPct: 87,
    });
  });

  it('parsea payload JSON moderno de Traccar Client v9+ (m/s a km/h y batería decimal)', () => {
    const parsed = parseTraccarJson({
      device_id: 'm20',
      location: {
        coords: {
          latitude: 12.14,
          longitude: -86.27,
          speed: 10,
          heading: 90,
          accuracy: 5.2,
        },
        battery: { level: 0.74 },
      },
    });
    expect(parsed).toEqual({
      deviceId: 'm20',
      latitud: 12.14,
      longitud: -86.27,
      velocidadKmh: 36,
      rumbo: 90,
      precisionM: 5.2,
      bateriaPct: 74,
    });
  });

  it('rechaza coordenadas fuera de rango o sin identificador de unidad', () => {
    expect(parseTraccarParams(new URLSearchParams('id=&lat=12.15&lon=-86.28'))).toBeNull();
    expect(parseTraccarParams(new URLSearchParams('id=M-19&lat=99.5&lon=-86.28'))).toBeNull();
  });
});

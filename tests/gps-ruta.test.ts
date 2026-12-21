import { describe, expect, it } from 'vitest';
import {
  calcularResumenRuta,
  formatearDuracionRuta,
  generarCsvRuta,
  haversineMetros,
} from '@/lib/domain/gps-ruta';
import type { UnidadUbicacionPunto } from '@/lib/domain/types';

describe('Cálculo y exportación de Historial de Recorrido GPS', () => {
  it('calcula distancia Haversine entre Estación BCBM y Metrocentro Managua (~3.2 km)', () => {
    const dist = haversineMetros(12.150787, -86.283996, 12.1274, -86.2649);
    expect(dist).toBeGreaterThan(2800);
    expect(dist).toBeLessThan(3800);
  });

  it('resume distancia, velocidad máxima/promedio y duración descartando ruido < 8 m', () => {
    const puntos: UnidadUbicacionPunto[] = [
      {
        id: 1,
        unidad_id: 1,
        salida_id: 10,
        fuente: 'TRACCAR',
        latitud: 12.150787,
        longitud: -86.283996,
        velocidad_kmh: 0,
        rumbo: 0,
        precision_m: 10,
        bateria_pct: 90,
        registrado_en: '2026-12-20T10:00:00',
      },
      {
        id: 2,
        unidad_id: 1,
        salida_id: 10,
        fuente: 'TRACCAR',
        latitud: 12.15079,
        longitud: -86.283995, // ~0.3m ruido en reposo -> debe ignorarse
        velocidad_kmh: 0,
        rumbo: 0,
        precision_m: 12,
        bateria_pct: 90,
        registrado_en: '2026-12-20T10:01:00',
      },
      {
        id: 3,
        unidad_id: 1,
        salida_id: 10,
        fuente: 'TRACCAR',
        latitud: 12.1386,
        longitud: -86.2784,
        velocidad_kmh: 48.5,
        rumbo: 160,
        precision_m: 8,
        bateria_pct: 89,
        registrado_en: '2026-12-20T10:04:00',
      },
      {
        id: 4,
        unidad_id: 1,
        salida_id: 10,
        fuente: 'TRACCAR',
        latitud: 12.1274,
        longitud: -86.2649,
        velocidad_kmh: 31.5,
        rumbo: 140,
        precision_m: 9,
        bateria_pct: 88,
        registrado_en: '2026-12-20T10:08:00',
      },
    ];

    const res = calcularResumenRuta(puntos);
    expect(res.totalPuntos).toBe(4);
    expect(res.distanciaKm).toBeGreaterThan(2.5);
    expect(res.velocidadMaxKmh).toBe(48.5);
    expect(res.velocidadPromKmh).toBe(40);
    expect(res.duracionSegundos).toBe(480);
    expect(formatearDuracionRuta(res.duracionSegundos)).toBe('8 min');

    const csv = generarCsvRuta('M-20', puntos);
    expect(csv).toContain('M-20');
    expect(csv).toContain('TRACCAR');
    expect(csv).toContain('48.5');
  });
});

import { describe, expect, it } from 'vitest';
import {
  construirReferenciaNicaragua,
  formatearCronometro,
  managuaTimestampToEpochMs,
  nivelAlertaCronometro,
  segundosDesdeManagua,
  segundosEntreManagua,
  textoFichaWhatsapp,
  urlGoogleMaps,
  urlWaze,
  urlWhatsappCompartir,
} from '@/lib/domain/cabina-helpers';
import { BCBM_ESTACION_CENTRAL } from '@/lib/domain/constants';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import managuaDistritos from '@/lib/domain/managua-distritos.json';

describe('Helpers operativos de cabina (Fase 1)', () => {
  it('calcula cronómetros en America/Managua (UTC-6) sin depender de la zona horaria del host', () => {
    // 2026-12-16 14:00:00 Managua = 2026-12-16T20:00:00Z
    const startMs = managuaTimestampToEpochMs('2026-12-16 14:00:00');
    expect(startMs).toBe(Date.UTC(2026, 11, 16, 20, 0, 0));

    const ahoraMs = Date.UTC(2026, 11, 16, 20, 12, 35); // 12m 35s después
    expect(segundosDesdeManagua('2026-12-16T14:00:00', ahoraMs)).toBe(755);
    expect(formatearCronometro(755)).toBe('12:35');
    expect(formatearCronometro(3665)).toBe('01:01:05');

    expect(segundosEntreManagua('2026-12-16 14:00:00', '2026-12-16 14:07:20')).toBe(440);
  });

  it('clasifica alertas de demora en ruta, en escena y en otros servicios', () => {
    expect(nivelAlertaCronometro({ enEscena: false, segundos: 600 }).nivel).toBe('normal');
    expect(nivelAlertaCronometro({ enEscena: false, segundos: 16 * 60 })).toEqual({
      nivel: 'warning',
      etiqueta: 'Verificar llegada',
    });
    expect(nivelAlertaCronometro({ enEscena: false, segundos: 26 * 60 })).toEqual({
      nivel: 'danger',
      etiqueta: 'Demora en ruta',
    });
    expect(nivelAlertaCronometro({ enEscena: true, segundos: 65 * 60 }).nivel).toBe('warning');
    expect(nivelAlertaCronometro({ enEscena: true, segundos: 125 * 60 }).nivel).toBe('danger');
    expect(
      nivelAlertaCronometro({ enEscena: false, segundos: 100 * 60, esOtroServicio: true }).nivel,
    ).toBe('warning');
  });

  it('construye referencias nicaragüenses y ficha de WhatsApp con enlaces Google Maps y Waze', () => {
    const dir = construirReferenciaNicaragua({
      puntoReferencia: 'De los semáforos del Iván Montenegro',
      cuadras: '2 cuadras',
      rumbo: 'al lago',
      complemento: 'casa esquinera portón rojo',
    });
    expect(dir).toBe('De los semáforos del Iván Montenegro, 2 cuadras al lago, casa esquinera portón rojo');

    expect(urlGoogleMaps(12.1364, -86.2514)).toContain('google.com/maps');
    expect(urlWaze(12.1364, -86.2514)).toContain('waze.com/ul');

    const ficha = textoFichaWhatsapp({
      acta: 'Acta A-010',
      tipo: 'Incendio estructural',
      prioridad: 'CRITICA',
      direccion: dir,
      escuadra: 'A',
      unidades: ['M-19', 'C-02'],
      latitud: 12.1364,
      longitud: -86.2514,
    });
    expect(ficha).toContain('*BCBM CABINA — Acta A-010*');
    expect(ficha).toContain('Unidades: M-19, C-02');
    expect(ficha).toContain('Google Maps:');
    expect(ficha).toContain('Waze:');
    expect(urlWhatsappCompartir(ficha, '505 8888-0000')).toContain('https://wa.me/50588880000?text=');
    expect(urlWhatsappCompartir(ficha)).toContain('https://wa.me/?text=');
  });

  it('incluye Estación BCBM contiguo al MTI, 7 Distritos de Managua y los 20 códigos de hospitales H-1 a H-20', () => {
    expect(BCBM_ESTACION_CENTRAL.latitud).toBeCloseTo(12.1508, 3);
    expect(BCBM_ESTACION_CENTRAL.longitud).toBeCloseTo(-86.284, 3);

    expect(managuaDistritos.features).toHaveLength(7);
    const nombresDistritos = managuaDistritos.features.map((f) => f.properties.nombre);
    expect(nombresDistritos).toEqual([
      'Distrito I',
      'Distrito II',
      'Distrito III',
      'Distrito IV',
      'Distrito V',
      'Distrito VI',
      'Distrito VII',
    ]);

    expect(HOSPITALES_MANAGUA).toHaveLength(20);
    expect(HOSPITALES_MANAGUA[0].codigo).toBe('H-1');
    expect(HOSPITALES_MANAGUA[19].codigo).toBe('H-20');
    const conGps = HOSPITALES_MANAGUA.filter((h) => h.latitud !== null && h.longitud !== null);
    expect(conGps).toHaveLength(17);
    for (const h of conGps) {
      expect(h.latitud!).toBeGreaterThan(12.05);
      expect(h.latitud!).toBeLessThan(12.2);
      expect(h.longitud!).toBeGreaterThan(-86.35);
      expect(h.longitud!).toBeLessThan(-86.18);
    }
  });
});

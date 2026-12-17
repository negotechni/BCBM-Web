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
} from '@/lib/domain/cabina-helpers';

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
  });
});

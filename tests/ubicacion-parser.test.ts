import { describe, expect, it } from 'vitest';
import {
  esHostMapaPermitido,
  estaEnNicaragua,
  extraerUrlDeTexto,
  parsearCoordenadasTexto,
} from '@/lib/domain/ubicacion-parser';

describe('ubicacion-parser (enlaces WhatsApp, Google Maps, Waze y coordenadas)', () => {
  it('extrae coordenadas de enlace estándar compartido por WhatsApp (maps.google.com/?q=)', () => {
    const res = parsearCoordenadasTexto('https://maps.google.com/?q=12.136389,-86.251389');
    expect(res).toEqual({
      latitud: 12.136389,
      longitud: -86.251389,
      fuente: 'Enlace WhatsApp / Google Maps',
      enNicaragua: true,
    });
  });

  it('extrae coordenadas de un mensaje completo copiado de WhatsApp con texto alrededor', () => {
    const res = parsearCoordenadasTexto(
      'Buenas tardes aquí es el incendio: https://maps.google.com/?q=12.150787,-86.283996 urge ayuda',
    );
    expect(res?.latitud).toBe(12.150787);
    expect(res?.longitud).toBe(-86.283996);
    expect(res?.enNicaragua).toBe(true);
  });

  it('prioriza el pin exacto (!3d...!4d...) sobre la cámara (/@...) en URLs largas de Google Maps', () => {
    const url =
      'https://www.google.com/maps/place/Estacion+BCBM/@12.140000,-86.250000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d12.150787!4d-86.283996';
    const res = parsearCoordenadasTexto(url);
    expect(res?.latitud).toBe(12.150787);
    expect(res?.longitud).toBe(-86.283996);
    expect(res?.fuente).toContain('pin exacto');
  });

  it('extrae coordenadas de enlace Google Maps /@lat,lon,zoom', () => {
    const res = parsearCoordenadasTexto('https://www.google.com/maps/@12.132541,-86.271234,18z');
    expect(res?.latitud).toBe(12.132541);
    expect(res?.longitud).toBe(-86.271234);
    expect(res?.enNicaragua).toBe(true);
  });

  it('extrae coordenadas de enlaces Waze (ll= y to=ll.)', () => {
    const w1 = parsearCoordenadasTexto('https://waze.com/ul?ll=12.12645,-86.26512&navigate=yes');
    expect(w1).toEqual({
      latitud: 12.12645,
      longitud: -86.26512,
      fuente: 'Enlace Waze',
      enNicaragua: true,
    });

    const w2 = parsearCoordenadasTexto('https://www.waze.com/live-map/directions?to=ll.12.1412%2C-86.2345');
    expect(w2?.latitud).toBe(12.1412);
    expect(w2?.longitud).toBe(-86.2345);
    expect(w2?.fuente).toBe('Enlace Waze');
  });

  it('extrae coordenadas de enlaces Apple Maps', () => {
    const res = parsearCoordenadasTexto('https://maps.apple.com/?ll=12.134500,-86.254300&q=Incidente');
    expect(res?.latitud).toBe(12.1345);
    expect(res?.longitud).toBe(-86.2543);
    expect(res?.fuente).toBe('Enlace Apple Maps');
  });

  it('extrae coordenadas en formato DMS (grados, minutos, segundos) con W u O', () => {
    const res = parsearCoordenadasTexto(`12°08'11.0"N 86°15'05.0"W`);
    expect(res).not.toBeNull();
    expect(res!.latitud).toBeCloseTo(12.136389, 5);
    expect(res!.longitud).toBeCloseTo(-86.251389, 5);
    expect(res!.enNicaragua).toBe(true);
  });

  it('extrae coordenadas decimales pegadas directamente', () => {
    const res = parsearCoordenadasTexto('12.136389, -86.251389');
    expect(res).toEqual({
      latitud: 12.136389,
      longitud: -86.251389,
      fuente: 'Coordenadas pegadas',
      enNicaragua: true,
    });
  });

  it('detecta cuando las coordenadas están fuera de Nicaragua y rechaza coordenadas inválidas', () => {
    const fuera = parsearCoordenadasTexto('https://maps.google.com/?q=40.7128,-74.0060');
    expect(fuera?.enNicaragua).toBe(false);
    expect(estaEnNicaragua(12.136, -86.251)).toBe(true);
    expect(estaEnNicaragua(40.7128, -74.006)).toBe(false);

    expect(parsearCoordenadasTexto('0.000, 0.000')).toBeNull();
    expect(parsearCoordenadasTexto('95.1234, -86.2513')).toBeNull();
    expect(parsearCoordenadasTexto('Dirección sin números')).toBeNull();
  });

  it('permite solo hosts de mapas autorizados (protección SSRF) y extrae URLs limpias', () => {
    expect(esHostMapaPermitido('https://maps.app.goo.gl/abc123XYZ')).toBe(true);
    expect(esHostMapaPermitido('https://goo.gl/maps/abc123')).toBe(true);
    expect(esHostMapaPermitido('https://maps.google.com/?q=12.13,-86.25')).toBe(true);
    expect(esHostMapaPermitido('https://waze.com/ul?ll=12.13,-86.25')).toBe(true);
    expect(esHostMapaPermitido('https://maps.apple.com/?ll=12.13,-86.25')).toBe(true);

    expect(esHostMapaPermitido('http://127.0.0.1:8080/secret')).toBe(false);
    expect(esHostMapaPermitido('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(esHostMapaPermitido('https://evil.example.com/maps.google.com')).toBe(false);
    expect(esHostMapaPermitido('ftp://maps.google.com/test')).toBe(false);

    expect(extraerUrlDeTexto('Ubicación: https://maps.app.goo.gl/AbCd1234.')).toBe(
      'https://maps.app.goo.gl/AbCd1234',
    );
  });
});

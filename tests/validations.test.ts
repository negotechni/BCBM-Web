import { describe, expect, it } from 'vitest';
import {
  coincideTokensBusqueda,
  estadoMovimientoSalida,
  nombreTipoServicio,
  normalizarBusqueda,
} from '@/lib/domain/constants';
import {
  formatearFecha,
  formatearFechaHora,
  rangoMesTimestamp,
  sumarDias,
} from '@/lib/domain/datetime';
import {
  permiteTransicionEmergencia,
  validarCoordenadas,
  validarNumeroActa,
  validarOpcionCatalogo,
  validarOrganizacionBombero,
  validarPassword,
  validarRangoFechas,
  validarTelefono,
} from '@/lib/domain/validations';

describe('Validaciones de dominio BCBM', () => {
  it('valida contraseñas (mínimo 8 caracteres y máximo 72 bytes UTF-8)', () => {
    expect(validarPassword('Segura2026!')).toBe('Segura2026!');
    expect(() => validarPassword('corta')).toThrow();
    expect(() => validarPassword('á'.repeat(40))).toThrow(); // 80 bytes UTF-8
  });

  it('valida números de acta y caracteres permitidos', () => {
    expect(validarNumeroActa(' A-2026/001 ', true)).toBe('A-2026/001');
    expect(validarNumeroActa('', false)).toBeNull();
    expect(() => validarNumeroActa('', true)).toThrow();
    expect(() => validarNumeroActa('-INVALIDA', true)).toThrow();
    expect(() => validarNumeroActa('A'.repeat(31), true)).toThrow();
  });

  it('valida teléfonos opcionales exigiendo al menos un dígito', () => {
    expect(validarTelefono(' +505 8888-1234 ')).toBe('+505 8888-1234');
    expect(validarTelefono('   ')).toBeNull();
    expect(() => validarTelefono('--- () +')).toThrow();
    expect(() => validarTelefono('abc123')).toThrow();
  });

  it('valida coordenadas en pareja y dentro de rangos geográficos', () => {
    expect(validarCoordenadas(null, null)).toEqual({ latitud: null, longitud: null });
    expect(validarCoordenadas(12.1364, -86.2514)).toEqual({ latitud: 12.1364, longitud: -86.2514 });
    expect(() => validarCoordenadas(12.13, null)).toThrow();
    expect(() => validarCoordenadas(91, -86)).toThrow();
    expect(() => validarCoordenadas(12, -181)).toThrow();
  });

  it('valida transiciones de estado de emergencia (sin reapertura)', () => {
    expect(permiteTransicionEmergencia('REPORTADA', 'EN_CURSO')).toBe(true);
    expect(permiteTransicionEmergencia('REPORTADA', 'CERRADA')).toBe(true);
    expect(permiteTransicionEmergencia('EN_CURSO', 'CERRADA')).toBe(true);
    expect(permiteTransicionEmergencia('CERRADA', 'REPORTADA')).toBe(false);
    expect(permiteTransicionEmergencia('CERRADA', 'EN_CURSO')).toBe(false);
  });

  it('exige compañía al asignar escuadra A/B', () => {
    expect(validarOrganizacionBombero('Compañía Central', 'A')).toEqual({
      compania: 'Compañía Central',
      escuadra: 'A',
    });
    expect(() => validarOrganizacionBombero(null, 'A')).toThrow(/compañía/i);
    expect(() => validarOrganizacionBombero('Compañía Central', 'C')).toThrow();
  });

  it('respeta límites de longitud por grupo de catálogo', () => {
    expect(validarOpcionCatalogo('TIPO_UNIDAD', 'Camión cisterna')).toBe('Camión cisterna');
    expect(() => validarOpcionCatalogo('TIPO_UNIDAD', 'X'.repeat(31))).toThrow();
    expect(() => validarOpcionCatalogo('RANGO', 'X'.repeat(41))).toThrow();
  });

  it('rechaza rangos de fechas invertidos', () => {
    expect(() => validarRangoFechas('2026-11-30', '2026-11-01')).toThrow();
    expect(() => validarRangoFechas('2026-11-01', '2026-11-30')).not.toThrow();
  });

  it('calcula correctamente estados de movimiento y fechas de Managua', () => {
    expect(estadoMovimientoSalida({ llegada: null, retorno: null }, false).texto).toBe('En camino');
    expect(estadoMovimientoSalida({ llegada: '2026-01-01T10:05:00', retorno: null }, false).texto).toBe('En lugar');
    expect(estadoMovimientoSalida({ llegada: '2026-01-01T10:05:00', retorno: '2026-01-01T10:40:00' }, false).texto).toBe('Retornó');
    expect(estadoMovimientoSalida({ llegada: null, retorno: null }, true).texto).toBe('En servicio');
    expect(estadoMovimientoSalida({ llegada: null, retorno: '2026-01-01T10:40:00' }, true).texto).toBe('Finalizado');

    expect(rangoMesTimestamp(2025, 12)).toEqual({
      desde: '2025-12-01T00:00:00',
      hasta: '2026-01-01T00:00:00',
    });
    expect(sumarDias('2025-01-31', 1)).toBe('2025-02-01');
    expect(formatearFecha('2026-12-16')).toBe('16/12/2026');
    expect(formatearFechaHora('2025-02-01 00:20:00')).toBe('01/02/2025 00:20:00');
    expect(normalizarBusqueda('Capitán José Peña')).toBe('capitan jose pena');
    expect(nombreTipoServicio('SUMINISTRO_AGUA')).toBe('Suministro de agua');
    expect(nombreTipoServicio('Inspección preventiva')).toBe('Inspección preventiva');
  });

  it('filtra personal y opciones con búsqueda multi-término por carnet, nombre, rango y compañía', () => {
    const fila = '#1040 Rafael Hernández Sánchez Bombero Quinta Compañía';
    expect(coincideTokensBusqueda(fila, '1040')).toBe(true);
    expect(coincideTokensBusqueda(fila, '#1040')).toBe(true);
    expect(coincideTokensBusqueda(fila, 'hernandez quinta')).toBe(true);
    expect(coincideTokensBusqueda(fila, 'rafael bombero')).toBe(true);
    expect(coincideTokensBusqueda(fila, 'capitan quinta')).toBe(false);
    expect(coincideTokensBusqueda(fila, '   ')).toBe(true);
  });
});

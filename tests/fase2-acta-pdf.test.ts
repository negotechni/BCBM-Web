import { describe, expect, it } from 'vitest';
import { calcularGlasgow, sugerirFormatoActa } from '@/lib/domain/actas-oficiales';
import { generarActaOficialPdf } from '@/lib/exports/acta-oficial-pdf';
import type { EmergenciaRow } from '@/lib/domain/types';

function baseActa(overrides: Partial<EmergenciaRow> = {}): EmergenciaRow {
  return {
    id: 42,
    version: 2,
    tipo_id: 1,
    tipo_nombre: 'Incendio estructural',
    direccion: 'De los semáforos del Iván, 2 cuadras al lago',
    descripcion: 'Fuego en cocina de vivienda',
    prioridad: 'CRITICA',
    estado: 'CERRADA',
    fecha_hora: '2026-12-16T14:00:00',
    fecha_cierre: '2026-12-16T15:10:00',
    registrado_por: 1,
    registrado_por_username: 'cabina1',
    numero_acta: 'A-042',
    escuadra: 'A',
    solicitante: 'María López',
    telefono: '8888-1111',
    descripcion_final: 'Incendio controlado y liquidado sin propagación.',
    resultado: 'ATENDIDA',
    latitud: 12.1364,
    longitud: -86.2514,
    salidas: [
      {
        id: 10,
        emergencia_id: 42,
        otro_servicio_id: null,
        unidad_id: 1,
        unidad_codigo: 'M-41',
        operador: { id: 2, nombre: 'Pedro Ruiz' },
        jefe: { id: 3, nombre: 'Juan Pérez' },
        participantes: [
          { id: 2, nombre: 'Pedro Ruiz' },
          { id: 3, nombre: 'Juan Pérez' },
        ],
        registrado_por: 1,
        salida: '2026-12-16T14:02:00',
        llegada: '2026-12-16T14:11:00',
        retorno: '2026-12-16T15:05:00',
        escuadra_departamento: 'A',
        tipo_servicio: null,
        detalle: null,
        numero_acta: 'A-042',
      },
    ],
    ...overrides,
  };
}

describe('Actas Oficiales BCBM (M-20, M-19, Incendios y Otras Emergencias)', () => {
  it('detecta automáticamente el formato propio para M-20, M-19, Incendios y Otras Emergencias', () => {
    const emM20 = baseActa({
      tipo_nombre: 'Emergencia médica',
      salidas: [{ ...baseActa().salidas![0], unidad_codigo: 'M-20' }],
    });
    const emM19 = baseActa({
      tipo_nombre: 'Accidente de tránsito',
      salidas: [{ ...baseActa().salidas![0], unidad_codigo: 'M-19' }],
    });
    const emInc = baseActa({ tipo_nombre: 'Incendio estructural' });
    const emOtras = baseActa({ tipo_nombre: 'Rescate', salidas: [] });

    expect(sugerirFormatoActa(emM20)).toBe('AMBULANCIA_M20');
    expect(sugerirFormatoActa(emM19)).toBe('AMBULANCIA_M19');
    expect(sugerirFormatoActa(emInc)).toBe('INCENDIOS');
    expect(sugerirFormatoActa(emOtras)).toBe('OTRAS_EMERGENCIAS');
  });

  it('calcula correctamente la Escala de Coma de Glasgow y clasificación de trauma', () => {
    expect(calcularGlasgow({ ocular: 4, verbal: 5, motora: 6 })).toEqual({
      total: 15,
      clasificacion: 'Trauma Leve (15/15)',
      nivel: 'leve',
    });
    expect(calcularGlasgow({ ocular: 3, verbal: 4, motora: 4 }).nivel).toBe('moderado');
    expect(calcularGlasgow({ ocular: 1, verbal: 2, motora: 3 }).nivel).toBe('grave');
  });

  it('genera PDFs oficiales válidos para los 4 formatos BCBM', () => {
    const formatos = ['AMBULANCIA_M20', 'AMBULANCIA_M19', 'INCENDIOS', 'OTRAS_EMERGENCIAS'] as const;
    for (const fmt of formatos) {
      const acta = baseActa({
        acta_formato: fmt,
        acta_datos:
          fmt === 'AMBULANCIA_M20'
            ? {
                correlativo: '0000402',
                categoria_prehospitalaria: true,
                paciente: { nombre: 'José Pérez', sexo: 'M', cedula: '001-010190-0001A', edad: '36' },
                glasgow: { ocular: 4, verbal: 5, motora: 6 },
                centro_asistencial: { hospital_codigo: 'H-8', medico: 'Dra. Gómez', codigo_minsa: '12345' },
              }
            : {},
      });
      const buf = generarActaOficialPdf(acta, [
        {
          nombre_archivo: 'evidencia.jpg',
          descripcion: 'Foto de escena',
          subido_en: '2026-12-16T15:08:00',
          subido_por_username: 'cabina1',
        },
      ]);
      expect(buf.length).toBeGreaterThan(2000);
      expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    }
  });
});

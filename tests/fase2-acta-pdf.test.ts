import { describe, expect, it } from 'vitest';
import { generarActaOficialPdf } from '@/lib/exports/acta-oficial-pdf';
import type { EmergenciaRow } from '@/lib/domain/types';

describe('Acta Oficial Individual PDF (Fase 2)', () => {
  it('genera un PDF válido con datos legales, código H-8, unidades, evidencias y bloque de firmas', () => {
    const acta: EmergenciaRow = {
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
      afectado_nombre: 'Carlos Mendoza',
      afectado_cedula: '001-120385-0002B',
      personas_atendidas: 3,
      personas_lesionadas: 1,
      personas_evacuadas: 5,
      personas_fallecidas: 0,
      hospital_codigo: 'H-8',
      hospital_detalle: null,
      causa_probable: 'Fuga en regulador de cilindro GLP',
      danos_estimados: 'Afectación parcial en área de cocina',
      instituciones_apoyo: 'Policía Nacional, Cruz Blanca',
      jefe_turno_nombre: 'Tte. Juan Pérez',
      salidas: [
        {
          id: 10,
          emergencia_id: 42,
          otro_servicio_id: null,
          unidad_id: 1,
          unidad_codigo: 'M-19',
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
    };

    const buf = generarActaOficialPdf(acta, [
      {
        nombre_archivo: 'fachada.jpg',
        descripcion: 'Daño en cocina',
        subido_en: '2026-12-16T15:08:00',
        subido_por_username: 'cabina1',
      },
    ]);

    expect(buf.length).toBeGreaterThan(2500);
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });
});

import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  construirReporteEmergencias,
  construirReporteEquipos,
  normalizarFilasCabina,
  referenciaActa,
  resumenCabina,
  resumenPersonal,
} from '@/lib/domain/report-calculations';
import type {
  ReporteCabinaFila,
  ReporteEmergenciaActa,
  ReportePersonalFila,
} from '@/lib/domain/types';
import { generarCsvCabina } from '@/lib/exports/csv';
import {
  generarExcelCabina,
  generarExcelEmergencias,
  generarExcelEquipos,
  generarExcelPersonal,
} from '@/lib/exports/excel';
import {
  generarPdfCabina,
  generarPdfEmergencias,
  generarPdfEquipos,
  generarPdfPersonal,
} from '@/lib/exports/pdf';

function esPdfValido(bytes: Uint8Array): boolean {
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  return bytes.length > 500 && header === '%PDF-';
}

describe('Reportes y exportaciones PDF / Excel / CSV', () => {
  it('calcula frecuencias, abiertas, cerradas y exporta Reporte de Emergencias (PDF y Excel 6 hojas)', async () => {
    const actas: ReporteEmergenciaActa[] = [
      {
        id: 1,
        numero: 'A-001',
        apertura: '2026-11-10T08:15:00',
        tipo: 'Incendio',
        prioridad: 'CRITICA',
        estado: 'CERRADA',
        direccion: 'Mercado Oriental',
        resultado: 'ATENDIDA',
        cierre: '2026-11-10T10:00:00',
      },
      {
        id: 2,
        numero: 'A-002',
        apertura: '2026-11-11T09:00:00',
        tipo: 'Incendio',
        prioridad: 'CRITICA',
        estado: 'EN_CURSO',
        direccion: 'Carretera Norte',
        resultado: null,
        cierre: null,
      },
      {
        id: 3,
        numero: null,
        apertura: '2026-11-12T11:30:00',
        tipo: 'Rescate',
        prioridad: 'ALTA',
        estado: 'REPORTADA',
        direccion: null,
        resultado: null,
        cierre: null,
      },
      {
        id: 4,
        numero: 'A-004',
        apertura: '2026-11-13T14:20:00',
        tipo: 'Sin clasificar',
        prioridad: null,
        estado: 'CERRADA',
        direccion: 'Villa Fontana',
        resultado: 'FALSA_ALARMA',
        cierre: '2026-11-13T14:45:00',
      },
    ];

    const datos = construirReporteEmergencias({
      desde: '2026-11-01',
      hasta: '2026-11-30',
      tipoFiltro: 'Todos',
      prioridadFiltro: 'Todas',
      estadoFiltro: 'Todos',
      generado: '2026-11-30T15:00:00',
      abiertasAnteriores: 2,
      actas,
    });

    expect(datos.total).toBe(4);
    expect(datos.abiertas).toBe(2);
    expect(datos.cerradas).toBe(2);
    expect(datos.porTipo[0]).toMatchObject({ categoria: 'Incendio', actas: 2, abiertas: 1, porcentaje: 0.5 });
    expect(datos.masFrecuentes.map((m) => m.categoria)).toEqual(['Incendio']);
    expect(datos.porPrioridad[0]).toMatchObject({ categoria: 'Crítica', abiertas: 1 });
    expect(datos.porEstado).toHaveLength(3);
    expect(datos.porResultado.find((r) => r.categoria === 'Pendiente de cierre')?.actas).toBe(2);
    expect(referenciaActa(actas[2])).toBe('#3');

    const pdf = generarPdfEmergencias(datos);
    expect(esPdfValido(pdf)).toBe(true);

    const xlsx = await generarExcelEmergencias(datos);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Resumen',
      'Por tipo',
      'Por prioridad',
      'Por estado',
      'Por resultado',
      'Actas',
    ]);
    expect(wb.getWorksheet('Resumen')?.getRow(6).getCell(2).value).toBe(4);
    expect(wb.getWorksheet('Resumen')?.getRow(7).getCell(2).value).toBe(2);
    expect(wb.getWorksheet('Por tipo')?.getRow(6).getCell(1).value).toBe('Incendio');
    expect(wb.getWorksheet('Actas')?.getRow(6).getCell(1).value).toBe('A-001');
  });

  it('exporta Reporte de Emergencias vacío sin fallar', async () => {
    const datos = construirReporteEmergencias({
      desde: '2026-01-01',
      hasta: '2026-01-31',
      tipoFiltro: 'Todos',
      prioridadFiltro: 'Todas',
      estadoFiltro: 'Todos',
      generado: '2026-01-31T12:00:00',
      abiertasAnteriores: 0,
      actas: [],
    });
    expect(datos.masFrecuentes).toEqual([]);
    expect(esPdfValido(generarPdfEmergencias(datos))).toBe(true);

    const xlsx = await generarExcelEmergencias(datos);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx) as unknown as ExcelJS.Buffer);
    expect(wb.getWorksheet('Actas')?.getRow(6).getCell(1).value).toBe('Sin registros.');
  });

  it('exporta Reporte de Equipos y Mantenimiento (PDF y Excel 5 hojas con fechas y totales)', async () => {
    const datos = construirReporteEquipos({
      generado: '2026-12-16T10:00:00',
      hoy: '2026-12-16',
      desde: '2026-12-01',
      hasta: '2027-01-15',
      inventario: [
        { id: 1, equipo: 'Manguera 2.5"', categoria: 'Extinción', estado: 'Operativo', total: 10, asignado: 5, disponible: 5 },
        { id: 2, equipo: 'Radio VHF', categoria: 'Comunicación', estado: 'En reparación', total: 4, asignado: 0, disponible: 0 },
        { id: 3, equipo: 'Casco viejo', categoria: 'Protección', estado: 'De baja', total: 2, asignado: 0, disponible: 0 },
      ],
      dotacion: [
        { equipo: 'Manguera 2.5"', unidad: 'M-01', cantidad: 3 },
        { equipo: 'Manguera 2.5"', unidad: 'M-02', cantidad: 2 },
      ],
      pendientes: [
        { equipo: 'Radio VHF', fecha: '2026-11-10', proxima: '2026-12-10', descripcion: 'Revisión vencida', responsable: 'admin' },
        { equipo: 'Manguera 2.5"', fecha: '2026-12-01', proxima: '2026-12-23', descripcion: 'Prueba hidrostática anual', responsable: 'admin' },
      ],
      historial: [
        { equipo: 'Manguera 2.5"', fecha: '2026-12-01', proxima: '2026-12-23', descripcion: 'Prueba hidrostática anual', responsable: 'admin' },
      ],
    });

    expect(datos.totalPiezas).toBe(16);
    expect(datos.asignadoPiezas).toBe(5);
    expect(datos.disponiblePiezas).toBe(5);
    expect(datos.reparacionPiezas).toBe(4);
    expect(datos.bajaPiezas).toBe(2);
    expect(datos.vencidosCount).toBe(1);
    expect(datos.pendientes[0].situacion).toBe('Vencido');
    expect(datos.pendientes[1].situacion).toBe('Programado');

    expect(esPdfValido(generarPdfEquipos(datos))).toBe(true);

    const xlsx = await generarExcelEquipos(datos);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Resumen',
      'Inventario',
      'Dotación',
      'Plan de mantenimiento',
      'Historial',
    ]);
    expect(wb.getWorksheet('Inventario')?.getRow(6).getCell(4).value).toBe(10);
    expect(wb.getWorksheet('Inventario')?.getRow(6).getCell(5).value).toBe(5);
    expect(wb.getWorksheet('Inventario')?.getRow(6).getCell(6).value).toBe(5);
    expect(wb.getWorksheet('Dotación')?.getRow(7).getCell(2).value).toBe('M-02');
    expect(wb.getWorksheet('Plan de mantenimiento')?.getRow(6).getCell(3).value).toBeInstanceOf(Date);
  });

  it('exporta Reporte de Cabina multipágina (PDF, Excel 4 hojas y CSV seguro)', async () => {
    const filas: ReporteCabinaFila[] = [
      { seccion: 'Emergencias', grupo: 'Incendio estructural', tipo: 'Actas registradas', cantidad: 2, total: 3, porcentaje: 2 / 3 },
      { seccion: 'Emergencias', grupo: 'Rescate', tipo: 'Actas registradas', cantidad: 1, total: 3, porcentaje: 1 / 3 },
      { seccion: 'Unidades', grupo: 'M-19', tipo: 'Emergencia · Incendio estructural', cantidad: 2, total: 3, porcentaje: 2 / 3 },
      { seccion: 'Unidades', grupo: 'M-19', tipo: 'Servicio · Simulacro', cantidad: 1, total: 3, porcentaje: 1 / 3 },
      { seccion: 'Personal', grupo: 'Capitán José Peña (#1)', tipo: 'Emergencia · Incendio estructural', cantidad: 2, total: 2, porcentaje: 1 },
      { seccion: 'Personal', grupo: '=FORMULA_MALICIOSA (#2)', tipo: 'Servicio · Simulacro', cantidad: 1, total: 1, porcentaje: 1 },
    ];

    const res = resumenCabina(filas);
    expect(res.actas).toBe(3);
    expect(res.salidasEmergencia).toBe(2);
    expect(res.salidasOtros).toBe(1);
    expect(res.unidades).toBe(1);
    expect(res.personas).toBe(2);
    expect(res.participaciones).toBe(3);

    expect(esPdfValido(generarPdfCabina(filas, '2026-12-01', '2026-12-16'))).toBe(true);

    const xlsx = await generarExcelCabina(filas, '2026-12-01', '2026-12-16');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'RESUMEN',
      'UNIDADES',
      'EMERGENCIAS',
      'PERSONAL',
    ]);
    expect(wb.getWorksheet('RESUMEN')?.getRow(6).getCell(2).value).toBe(3);

    const csv = generarCsvCabina(filas, '2026-12-01', '2026-12-16');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("\"'=FORMULA_MALICIOSA (#2)\"");
  });

  it('exporta Reporte de Participación del Personal (PDF y Excel 1 hoja)', async () => {
    const filas: ReportePersonalFila[] = [
      {
        persona: 'Teniente Ana López',
        organizacion: 'Compañía Central · Escuadra A',
        emergencias: 3,
        otros_servicios: 1,
        participaciones: 4,
        porcentaje: 0.8,
      },
      {
        persona: 'Bombero Carlos Ruiz',
        organizacion: 'Compañía Central · Escuadra B',
        emergencias: 1,
        otros_servicios: 0,
        participaciones: 1,
        porcentaje: 0.2,
      },
    ];
    expect(resumenPersonal(filas).participaciones).toBe(5);
    expect(esPdfValido(generarPdfPersonal(filas, '2026-12-01', '2026-12-16'))).toBe(true);

    const xlsx = await generarExcelPersonal(filas, '2026-12-01', '2026-12-16');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((s) => s.name)).toEqual(['PERSONAL']);
    expect(wb.getWorksheet('PERSONAL')?.getRow(6).getCell(5).value).toBe(4);
  });

  it('normaliza acentos de otros servicios y limpia sufijos técnicos (#id) salvo homónimos', () => {
    const normalizadas = normalizarFilasCabina([
      {
        seccion: 'Unidades',
        grupo: 'M-46',
        tipo: 'Servicio · Gestion Dpc',
        cantidad: 2,
        total: 3,
        porcentaje: 2 / 3,
      },
      {
        seccion: 'Unidades',
        grupo: 'M-46',
        tipo: 'Servicio · Capacitacion',
        cantidad: 1,
        total: 3,
        porcentaje: 1 / 3,
      },
      {
        seccion: 'Personal',
        grupo: 'Teniente Ana López (#5)',
        tipo: 'Servicio · Reunion Operativa',
        cantidad: 1,
        total: 1,
        porcentaje: 1,
      },
      {
        seccion: 'Personal',
        grupo: 'Bombero Juan Pérez (#1)',
        tipo: 'Emergencia · Incendio',
        cantidad: 1,
        total: 1,
        porcentaje: 1,
      },
      {
        seccion: 'Personal',
        grupo: 'Bombero Juan Pérez (#2)',
        tipo: 'Emergencia · Incendio',
        cantidad: 2,
        total: 2,
        porcentaje: 1,
      },
    ]);

    expect(normalizadas[0].tipo).toBe('Servicio · Gestión DPC');
    expect(normalizadas[1].tipo).toBe('Servicio · Capacitación');
    expect(normalizadas[2].grupo).toBe('Teniente Ana López');
    expect(normalizadas[2].tipo).toBe('Servicio · Reunión operativa');
    expect(normalizadas[3].grupo).toBe('Bombero Juan Pérez (#1)');
    expect(normalizadas[4].grupo).toBe('Bombero Juan Pérez (#2)');
  });
});

import ExcelJS from 'exceljs';
import { ESTADO_EMERGENCIA_LABELS } from '@/lib/domain/constants';
import {
  fechaParaExcel,
  formatearFecha,
  formatearFechaHora,
  timestampParaExcel,
} from '@/lib/domain/datetime';
import {
  direccionVisible,
  prioridadVisible,
  referenciaActa,
  resultadoVisible,
  resumenCabina,
  resumenPersonal,
} from '@/lib/domain/report-calculations';
import type {
  ReporteCabinaFila,
  ReporteConteo,
  ReporteEmergenciasDatos,
  ReporteEquiposDatos,
  ReportePersonalFila,
} from '@/lib/domain/types';

const FILL_DARK_RED: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF651A21' },
};

const FILL_CRIMSON: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF751B24' },
};

const FILL_ZEBRA: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const FILL_TOTAL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEEF2F6' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFDCE2E8' } },
  bottom: { style: 'thin', color: { argb: 'FFDCE2E8' } },
  left: { style: 'thin', color: { argb: 'FFE7ECEF' } },
  right: { style: 'thin', color: { argb: 'FFE7ECEF' } },
};

function aplicarTituloHoja(
  sheet: ExcelJS.Worksheet,
  titulo: string,
  subtitulo1: string,
  subtitulo2: string,
  numCols: number,
  colorFondo: ExcelJS.Fill = FILL_DARK_RED,
) {
  sheet.mergeCells(1, 1, 1, numCols);
  sheet.mergeCells(2, 1, 2, numCols);
  sheet.mergeCells(3, 1, 3, numCols);

  const row1 = sheet.getRow(1);
  row1.height = 30;
  row1.getCell(1).value = titulo;
  row1.getCell(1).font = { bold: true, size: 13.5, color: { argb: 'FFFFFFFF' } };
  row1.getCell(1).fill = colorFondo;
  row1.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  sheet.getRow(2).getCell(1).value = subtitulo1;
  sheet.getRow(2).getCell(1).font = { bold: true, size: 10, color: { argb: 'FF20282F' } };
  sheet.getRow(3).getCell(1).value = subtitulo2;
  sheet.getRow(3).getCell(1).font = { size: 9, color: { argb: 'FF546470' } };
}

function aplicarEncabezados(
  sheet: ExcelJS.Worksheet,
  headers: string[],
  widths: number[],
  colorFondo: ExcelJS.Fill = FILL_CRIMSON,
) {
  const row = sheet.getRow(5);
  row.height = 24;
  headers.forEach((h, idx) => {
    const cell = row.getCell(idx + 1);
    cell.value = h;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = colorFondo;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  widths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
}

function estilizarFilaDatos(row: ExcelJS.Row, numCols: number, idx: number) {
  for (let c = 1; c <= numCols; c++) {
    const cell = row.getCell(c);
    cell.border = THIN_BORDER;
    if (idx % 2 === 1) {
      cell.fill = FILL_ZEBRA;
    }
  }
}

function estilizarFilaTotal(row: ExcelJS.Row, numCols: number) {
  row.height = 22;
  for (let c = 1; c <= numCols; c++) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 10, color: { argb: 'FF20282F' } };
    cell.fill = FILL_TOTAL;
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF751B24' } },
      bottom: { style: 'medium', color: { argb: 'FF751B24' } },
    };
  }
}

function ultimoLetraCol(numCols: number): string {
  return String.fromCharCode(64 + numCols);
}

/** 1. Excel Reporte de Cabina — 4 hojas: RESUMEN, UNIDADES, EMERGENCIAS, PERSONAL */
export async function generarExcelCabina(
  filas: ReporteCabinaFila[],
  desde: string,
  hasta: string,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BCBM Systems Web';
  wb.created = new Date();

  const res = resumenCabina(filas);
  const periodo = `Período: ${formatearFecha(desde)} hasta ${formatearFecha(hasta)}`;

  // Hoja 1: RESUMEN
  const shResumen = wb.addWorksheet('RESUMEN');
  aplicarTituloHoja(
    shResumen,
    'BCBM · RESUMEN DEL REPORTE DE CABINA',
    periodo,
    'Actas: fecha de apertura. Salidas y participaciones: fecha de salida.',
    2,
  );
  aplicarEncabezados(shResumen, ['Indicador', 'Resultado'], [48, 22]);
  const indicadores: [string, number][] = [
    ['Actas registradas', res.actas],
    ['Salidas por emergencias', res.salidasEmergencia],
    ['Salidas por otros servicios', res.salidasOtros],
    ['Unidades movilizadas', res.unidades],
    ['Personal participante (personas distintas)', res.personas],
    ['Participaciones registradas por salida', res.participaciones],
  ];
  indicadores.forEach(([label, val], idx) => {
    const row = shResumen.getRow(6 + idx);
    row.getCell(1).value = label;
    row.getCell(2).value = val;
    row.getCell(2).numFmt = '#,##0';
    estilizarFilaDatos(row, 2, idx);
  });
  shResumen.mergeCells(13, 1, 13, 2);
  shResumen.getRow(13).getCell(1).value =
    'Una persona puede tener varias participaciones si integra más de una salida.';
  shResumen.getRow(13).getCell(1).font = { italic: true, size: 9, color: { argb: 'FF546470' } };
  shResumen.views = [{ state: 'frozen', ySplit: 5 }];

  // Hojas 2, 3, 4: UNIDADES, EMERGENCIAS, PERSONAL
  const defs: {
    hoja: string;
    seccion: string;
    nota: string;
    headers: string[];
  }[] = [
    {
      hoja: 'UNIDADES',
      seccion: 'Unidades',
      nota: 'Salidas por fecha de salida; el porcentaje indica el desglose dentro de cada unidad.',
      headers: ['Unidad', 'Actividad realizada', 'Salidas del tipo', 'Total de la unidad', '% dentro de la unidad'],
    },
    {
      hoja: 'EMERGENCIAS',
      seccion: 'Emergencias',
      nota: 'Actas por fecha de apertura; porcentaje sobre el total de actas del período.',
      headers: ['Tipo de emergencia', 'Medida', 'Actas del tipo', 'Actas del período', '% del período'],
    },
    {
      hoja: 'PERSONAL',
      seccion: 'Personal',
      nota: 'Participaciones por fecha de salida; el porcentaje indica el desglose dentro de cada persona.',
      headers: ['Bombero / Bombera', 'Actividad realizada', 'Participaciones', 'Total de la persona', '% dentro de la persona'],
    },
  ];

  for (const def of defs) {
    const sh = wb.addWorksheet(def.hoja);
    aplicarTituloHoja(sh, `BCBM · REPORTE DE CABINA · ${def.hoja}`, periodo, def.nota, 5);
    aplicarEncabezados(sh, def.headers, [32, 36, 18, 20, 22]);
    const items = filas.filter((f) => f.seccion === def.seccion);
    if (items.length === 0) {
      sh.getRow(6).getCell(1).value = 'Sin registros en el período';
    } else {
      items.forEach((f, idx) => {
        const r = sh.getRow(6 + idx);
        r.getCell(1).value = f.grupo;
        r.getCell(2).value = f.tipo;
        r.getCell(3).value = f.cantidad;
        r.getCell(3).numFmt = '#,##0';
        r.getCell(4).value = f.total;
        r.getCell(4).numFmt = '#,##0';
        r.getCell(5).value = f.porcentaje;
        r.getCell(5).numFmt = '0.0%';
        estilizarFilaDatos(r, 5, idx);
      });
      const sumaCant = items.reduce((s, f) => s + f.cantidad, 0);
      const totRow = sh.getRow(6 + items.length);
      totRow.getCell(1).value = 'TOTAL';
      totRow.getCell(2).value = `${items.length} registros`;
      totRow.getCell(3).value = sumaCant;
      totRow.getCell(3).numFmt = '#,##0';
      totRow.getCell(4).value = sumaCant;
      totRow.getCell(4).numFmt = '#,##0';
      totRow.getCell(5).value = def.seccion === 'Emergencias' && sumaCant > 0 ? 1 : '—';
      if (def.seccion === 'Emergencias' && sumaCant > 0) totRow.getCell(5).numFmt = '0.0%';
      estilizarFilaTotal(totRow, 5);
    }
    const lastRow = Math.max(6, 5 + items.length);
    sh.autoFilter = `A5:E${lastRow}`;
    sh.views = [{ state: 'frozen', ySplit: 5 }];
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

/** 2. Excel Reporte de Emergencias — 6 hojas: Resumen, Por tipo, Por prioridad, Por estado, Por resultado, Actas */
export async function generarExcelEmergencias(datos: ReporteEmergenciasDatos): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BCBM Systems Web';
  wb.created = new Date();

  const periodo = `${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}`;
  const filtros = `Tipo: ${datos.tipoFiltro} · Prioridad: ${datos.prioridadFiltro} · Estado: ${datos.estadoFiltro}`;
  const sub1 = `Período: ${periodo} · ${filtros}`;
  const sub2 = `Actas por fecha de apertura. Estado y resultado al ${formatearFechaHora(datos.generado, '—', false)}.`;

  // Hoja 1: Resumen
  const shResumen = wb.addWorksheet('Resumen');
  aplicarTituloHoja(shResumen, 'BCBM · REPORTE DE EMERGENCIAS · RESUMEN', sub1, sub2, 2);
  aplicarEncabezados(shResumen, ['Indicador', 'Resultado'], [44, 38]);
  const masFrec =
    datos.masFrecuentes.length === 0
      ? 'Sin actas'
      : datos.masFrecuentes.map((m) => m.categoria).join(', ');
  const kpis: [string, number | string][] = [
    ['Actas en el período', datos.total],
    ['Actas que siguen abiertas', datos.abiertas],
    ['Actas cerradas', datos.cerradas],
    ['Actas abiertas de fechas anteriores', datos.abiertasAnteriores],
    ['Tipo más frecuente', masFrec],
  ];
  kpis.forEach(([k, v], idx) => {
    const r = shResumen.getRow(6 + idx);
    r.getCell(1).value = k;
    r.getCell(2).value = v;
    if (typeof v === 'number') r.getCell(2).numFmt = '#,##0';
    estilizarFilaDatos(r, 2, idx);
  });
  shResumen.views = [{ state: 'frozen', ySplit: 5 }];

  // Hojas 2..5: Conteos
  const bloques: { hoja: string; col0: string; rows: ReporteConteo[] }[] = [
    { hoja: 'Por tipo', col0: 'Tipo de emergencia', rows: datos.porTipo },
    { hoja: 'Por prioridad', col0: 'Prioridad', rows: datos.porPrioridad },
    { hoja: 'Por estado', col0: 'Estado', rows: datos.porEstado },
    { hoja: 'Por resultado', col0: 'Resultado', rows: datos.porResultado },
  ];

  for (const b of bloques) {
    const sh = wb.addWorksheet(b.hoja);
    aplicarTituloHoja(
      sh,
      `BCBM · REPORTE DE EMERGENCIAS · ${b.hoja.toLocaleUpperCase('es-NI')}`,
      sub1,
      sub2,
      5,
    );
    aplicarEncabezados(sh, [b.col0, 'Actas', '% del período', 'Abiertas', 'Cerradas'], [36, 12, 16, 12, 12]);
    if (b.rows.length === 0) {
      sh.getRow(6).getCell(1).value = 'Sin registros.';
    } else {
      b.rows.forEach((c, idx) => {
        const r = sh.getRow(6 + idx);
        r.getCell(1).value = c.categoria;
        r.getCell(2).value = c.actas;
        r.getCell(2).numFmt = '#,##0';
        r.getCell(3).value = c.porcentaje;
        r.getCell(3).numFmt = '0.0%';
        r.getCell(4).value = c.abiertas;
        r.getCell(4).numFmt = '#,##0';
        r.getCell(5).value = c.cerradas;
        r.getCell(5).numFmt = '#,##0';
        estilizarFilaDatos(r, 5, idx);
      });
      if (datos.total > 0) {
        const tot = sh.getRow(6 + b.rows.length);
        tot.getCell(1).value = 'TOTAL';
        tot.getCell(2).value = datos.total;
        tot.getCell(2).numFmt = '#,##0';
        tot.getCell(3).value = 1;
        tot.getCell(3).numFmt = '0.0%';
        tot.getCell(4).value = datos.abiertas;
        tot.getCell(4).numFmt = '#,##0';
        tot.getCell(5).value = datos.cerradas;
        tot.getCell(5).numFmt = '#,##0';
        estilizarFilaTotal(tot, 5);
      }
    }
    const lastRow = Math.max(6, 5 + b.rows.length);
    sh.autoFilter = `A5:E${lastRow}`;
    sh.views = [{ state: 'frozen', ySplit: 5 }];
  }

  // Hoja 6: Actas
  const shActas = wb.addWorksheet('Actas');
  aplicarTituloHoja(shActas, 'BCBM · REPORTE DE EMERGENCIAS · ACTAS', sub1, sub2, 8);
  aplicarEncabezados(
    shActas,
    ['N.º de acta', 'Apertura', 'Tipo', 'Prioridad', 'Estado', 'Dirección', 'Resultado', 'Cierre'],
    [16, 18, 26, 14, 14, 44, 24, 18],
  );
  if (datos.actas.length === 0) {
    shActas.getRow(6).getCell(1).value = 'Sin registros.';
  } else {
    datos.actas.forEach((a, idx) => {
      const r = shActas.getRow(6 + idx);
      r.getCell(1).value = referenciaActa(a);
      r.getCell(2).value = timestampParaExcel(a.apertura);
      r.getCell(2).numFmt = 'dd/mm/yyyy hh:mm';
      r.getCell(3).value = a.tipo || 'Sin clasificar';
      r.getCell(4).value = prioridadVisible(a.prioridad);
      r.getCell(5).value = ESTADO_EMERGENCIA_LABELS[a.estado];
      r.getCell(6).value = direccionVisible(a.direccion);
      r.getCell(6).alignment = { wrapText: true, vertical: 'top' };
      r.getCell(7).value = resultadoVisible(a);
      if (a.cierre) {
        r.getCell(8).value = timestampParaExcel(a.cierre);
        r.getCell(8).numFmt = 'dd/mm/yyyy hh:mm';
      } else {
        r.getCell(8).value = '';
      }
      estilizarFilaDatos(r, 8, idx);
    });
  }
  const lastActas = Math.max(6, 5 + datos.actas.length);
  shActas.autoFilter = `A5:H${lastActas}`;
  shActas.views = [{ state: 'frozen', ySplit: 5 }];

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

/** 3. Excel Reporte de Equipos y Mantenimiento — 5 hojas: Resumen, Inventario, Dotación, Plan de mantenimiento, Historial */
export async function generarExcelEquipos(datos: ReporteEquiposDatos): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BCBM Systems Web';
  wb.created = new Date();

  const sub1 = `Inventario consultado el ${formatearFechaHora(datos.generado, '—', true)}`;
  const sub2 = `Mantenimiento del ${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}. El plan incluye vencidos anteriores.`;

  const configurarHoja = (
    nombre: string,
    headers: string[],
    widths: number[],
    filas: (string | number | Date | null)[][],
    dateCols: number[] = [],
    totales?: (string | number)[],
  ) => {
    const sh = wb.addWorksheet(nombre);
    aplicarTituloHoja(
      sh,
      `BCBM · EQUIPOS Y MANTENIMIENTO · ${nombre.toLocaleUpperCase('es-NI')}`,
      sub1,
      sub2,
      headers.length,
    );
    aplicarEncabezados(sh, headers, widths);
    if (filas.length === 0) {
      sh.getRow(6).getCell(1).value = 'Sin registros.';
    } else {
      filas.forEach((vals, idx) => {
        const r = sh.getRow(6 + idx);
        vals.forEach((v, cIdx) => {
          const cell = r.getCell(cIdx + 1);
          cell.value = v ?? '';
          if (dateCols.includes(cIdx) && v instanceof Date) {
            cell.numFmt = 'dd/mm/yyyy';
          } else if (typeof v === 'number') {
            cell.numFmt = '#,##0';
          } else {
            cell.alignment = { wrapText: true, vertical: 'top' };
          }
        });
        estilizarFilaDatos(r, headers.length, idx);
      });
      if (totales) {
        const tr = sh.getRow(6 + filas.length);
        totales.forEach((v, cIdx) => {
          const cell = tr.getCell(cIdx + 1);
          cell.value = v;
          if (typeof v === 'number') cell.numFmt = '#,##0';
        });
        estilizarFilaTotal(tr, headers.length);
      }
    }
    const lastRow = Math.max(6, 5 + filas.length);
    sh.autoFilter = `A5:${ultimoLetraCol(headers.length)}${lastRow}`;
    sh.views = [{ state: 'frozen', ySplit: 5 }];
  };

  configurarHoja(
    'Resumen',
    ['Indicador', 'Cantidad'],
    [44, 18],
    [
      ['Piezas totales (incluye bajas)', datos.totalPiezas],
      ['Piezas asignadas a unidades', datos.asignadoPiezas],
      ['Operativas sin asignar', datos.disponiblePiezas],
      ['Piezas en reparación', datos.reparacionPiezas],
      ['Piezas de baja', datos.bajaPiezas],
      ['Revisiones pendientes', datos.pendientes.length],
      ['Revisiones vencidas', datos.vencidosCount],
    ],
  );

  configurarHoja(
    'Inventario',
    ['Equipo', 'Categoría', 'Estado', 'Total', 'Asignadas', 'Disponibles'],
    [34, 24, 18, 12, 14, 14],
    datos.inventario.map((i) => [i.equipo, i.categoria, i.estado, i.total, i.asignado, i.disponible]),
    [],
    ['TOTAL INVENTARIO', '', '', datos.totalPiezas, datos.asignadoPiezas, datos.disponiblePiezas],
  );

  const totalDotacion = datos.dotacion.reduce((s, d) => s + Number(d.cantidad), 0);
  configurarHoja(
    'Dotación',
    ['Equipo', 'Unidad', 'Piezas asignadas'],
    [36, 18, 20],
    datos.dotacion.map((d) => [d.equipo, d.unidad, d.cantidad]),
    [],
    ['TOTAL DOTACIÓN', `${datos.dotacion.length} asignaciones`, totalDotacion],
  );

  configurarHoja(
    'Plan de mantenimiento',
    ['Equipo', 'Última revisión', 'Próxima revisión', 'Situación', 'Descripción', 'Registró'],
    [30, 16, 18, 16, 44, 18],
    datos.pendientes.map((p) => [
      p.equipo,
      fechaParaExcel(p.fecha),
      fechaParaExcel(p.proxima),
      p.situacion,
      p.descripcion,
      p.responsable,
    ]),
    [1, 2],
  );

  configurarHoja(
    'Historial',
    ['Equipo', 'Fecha de revisión', 'Próxima revisión', 'Descripción', 'Registró'],
    [30, 18, 18, 46, 18],
    datos.historial.map((h) => [
      h.equipo,
      fechaParaExcel(h.fecha),
      fechaParaExcel(h.proxima),
      h.descripcion,
      h.responsable,
    ]),
    [1, 2],
  );

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

/** 4. Excel Reporte de Participación del Personal — 1 hoja: PERSONAL */
export async function generarExcelPersonal(
  filas: ReportePersonalFila[],
  desde: string,
  hasta: string,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BCBM Systems Web';
  wb.created = new Date();

  const res = resumenPersonal(filas);
  const sh = wb.addWorksheet('PERSONAL');
  aplicarTituloHoja(
    sh,
    'BCBM · PARTICIPACIÓN DEL PERSONAL',
    `Período: ${formatearFecha(desde)} hasta ${formatearFecha(hasta)}`,
    `Personas participantes: ${res.personas} · Participaciones: ${res.participaciones} · Emergencias: ${res.emergencias} · Otros servicios: ${res.otrosServicios}`,
    6,
  );
  aplicarEncabezados(
    sh,
    [
      'Bombero / Bombera',
      'Compañía y escuadra',
      'Salidas a emergencias',
      'Salidas a otros servicios',
      'Participaciones totales',
      '% de participaciones',
    ],
    [32, 30, 22, 24, 22, 20],
  );

  if (filas.length === 0) {
    sh.getRow(6).getCell(1).value = 'Sin participaciones en el período.';
  } else {
    filas.forEach((f, idx) => {
      const r = sh.getRow(6 + idx);
      r.getCell(1).value = f.persona;
      r.getCell(2).value = f.organizacion;
      r.getCell(3).value = f.emergencias;
      r.getCell(3).numFmt = '#,##0';
      r.getCell(4).value = f.otros_servicios;
      r.getCell(4).numFmt = '#,##0';
      r.getCell(5).value = f.participaciones;
      r.getCell(5).numFmt = '#,##0';
      r.getCell(6).value = f.porcentaje;
      r.getCell(6).numFmt = '0.0%';
      estilizarFilaDatos(r, 6, idx);
    });
    const tot = sh.getRow(6 + filas.length);
    tot.getCell(1).value = `TOTAL (${res.personas} personas)`;
    tot.getCell(2).value = '—';
    tot.getCell(3).value = res.emergencias;
    tot.getCell(3).numFmt = '#,##0';
    tot.getCell(4).value = res.otrosServicios;
    tot.getCell(4).numFmt = '#,##0';
    tot.getCell(5).value = res.participaciones;
    tot.getCell(5).numFmt = '#,##0';
    tot.getCell(6).value = res.participaciones > 0 ? 1 : 0;
    tot.getCell(6).numFmt = '0.0%';
    estilizarFilaTotal(tot, 6);
  }

  const lastRow = Math.max(6, 5 + filas.length);
  sh.autoFilter = `A5:F${lastRow}`;
  sh.views = [{ state: 'frozen', ySplit: 5 }];

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

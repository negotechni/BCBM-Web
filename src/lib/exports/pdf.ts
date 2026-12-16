import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ESTADO_EMERGENCIA_LABELS } from '@/lib/domain/constants';
import {
  formatearFecha,
  formatearFechaHora,
  formatearPorcentaje,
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
  ReporteEmergenciasDatos,
  ReporteEquiposDatos,
  ReportePersonalFila,
} from '@/lib/domain/types';

const CRIMSON_TITLE: [number, number, number] = [155, 28, 43]; // #9B1C2B
const CRIMSON_HEAD: [number, number, number] = [116, 27, 36]; // #741B24
const SECTION_BG: [number, number, number] = [243, 244, 246]; // #F3F4F6
const MUTED_TEXT: [number, number, number] = [84, 100, 112]; // #546470
const BODY_TEXT: [number, number, number] = [32, 40, 47];

function crearDocumentoA4Horizontal(): jsPDF {
  return new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });
}

function pintarPieDePagina(doc: jsPDF, textoIzquierdo: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    doc.setDrawColor(229, 231, 235);
    doc.line(34, pageHeight - 30, pageWidth - 34, pageHeight - 30);
    doc.text(textoIzquierdo, 34, pageHeight - 16);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 34, pageHeight - 16, { align: 'right' });
  }
}

function lastY(doc: jsPDF, fallback: number): number {
  const maybe = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof maybe === 'number' ? maybe : fallback;
}

/** 1. PDF Reporte de Cabina */
export function generarPdfCabina(
  filas: ReporteCabinaFila[],
  desde: string,
  hasta: string,
): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const resumen = resumenCabina(filas);
  const periodo = `${formatearFecha(desde)} al ${formatearFecha(hasta)}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...CRIMSON_TITLE);
  doc.text('CUERPO DE BOMBEROS · REPORTE DE CABINA', 34, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BODY_TEXT);
  doc.text(`Período: ${periodo}`, 34, 60);

  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  const resLines = doc.splitTextToSize(
    `${resumen.textoGlobal}\nCriterio temporal: actas por fecha de apertura; salidas y participaciones por fecha de salida.\nEl porcentaje en Emergencias se calcula sobre actas del período; en Unidades y Personal, dentro de cada grupo.`,
    774,
  );
  doc.text(resLines, 34, 76);

  let y = 76 + resLines.length * 11 + 8;
  const secciones = ['Unidades', 'Emergencias', 'Personal'];

  for (const sec of secciones) {
    const items = filas.filter((f) => f.seccion === sec);
    const body =
      items.length === 0
        ? [['Sin registros en el período', '—', '0', '0', '0.0%']]
        : items.map((f) => [
            f.grupo,
            f.tipo,
            f.cantidad.toLocaleString('es-NI'),
            f.total.toLocaleString('es-NI'),
            formatearPorcentaje(f.porcentaje),
          ]);

    if (y > 490) {
      doc.addPage();
      y = 36;
    }

    doc.setFillColor(...SECTION_BG);
    doc.rect(34, y, 774, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...CRIMSON_HEAD);
    doc.text(sec, 42, y + 14);

    autoTable(doc, {
      startY: y + 22,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [
        [
          sec === 'Unidades'
            ? 'Unidad'
            : sec === 'Emergencias'
              ? 'Tipo de emergencia'
              : 'Persona',
          'Tipo de actividad',
          sec === 'Unidades'
            ? 'Salidas del tipo'
            : sec === 'Emergencias'
              ? 'Actas del tipo'
              : 'Participaciones',
          sec === 'Unidades'
            ? 'Total de la unidad'
            : sec === 'Emergencias'
              ? 'Actas del período'
              : 'Total de la persona',
          'Porcentaje',
        ],
      ],
      body,
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        textColor: BODY_TEXT,
        cellPadding: 5,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: CRIMSON_HEAD,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 190 },
        1: { cellWidth: 232 },
        2: { halign: 'right', cellWidth: 105 },
        3: { halign: 'right', cellWidth: 135, fontStyle: 'bold' },
        4: { halign: 'right', cellWidth: 110 },
      },
    });

    y = lastY(doc, y + 60) + 14;
  }

  pintarPieDePagina(doc, 'BCBM Systems · Generado desde Reportes de cabina');
  return new Uint8Array(doc.output('arraybuffer'));
}

/** 2. PDF Reporte de Emergencias */
export function generarPdfEmergencias(datos: ReporteEmergenciasDatos): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const periodo = `${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}`;
  const filtros = `Tipo: ${datos.tipoFiltro} · Prioridad: ${datos.prioridadFiltro} · Estado: ${datos.estadoFiltro}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...CRIMSON_TITLE);
  doc.text('BCBM · REPORTE DE EMERGENCIAS', 34, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...BODY_TEXT);
  doc.text(`Período: ${periodo} · ${filtros}`, 34, 57);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(datos.resumen, 34, 73);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(datos.frecuencia, 34, 87);
  doc.text(datos.pendientesTexto, 34, 100);
  doc.text(
    `Las actas se ubican en el período por su fecha de apertura. Estado y resultado al ${formatearFechaHora(datos.generado, '—', false)}.`,
    34,
    113,
  );

  let y = 126;

  const tablasConteo: {
    titulo: string;
    col0: string;
    filas: ReporteEmergenciasDatos['porTipo'];
    vacio: string;
  }[] = [
    {
      titulo: 'Tipos de emergencia más frecuentes',
      col0: 'Tipo de emergencia',
      filas: datos.porTipo,
      vacio: 'Sin actas en el período.',
    },
    { titulo: 'Actas por prioridad', col0: 'Prioridad', filas: datos.porPrioridad, vacio: 'Sin registros.' },
    { titulo: 'Actas por estado', col0: 'Estado', filas: datos.porEstado, vacio: 'Sin registros.' },
    { titulo: 'Actas por resultado', col0: 'Resultado', filas: datos.porResultado, vacio: 'Sin registros.' },
  ];

  for (const bloque of tablasConteo) {
    if (y > 480) {
      doc.addPage();
      y = 36;
    }
    doc.setFillColor(...SECTION_BG);
    doc.rect(34, y, 774, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...CRIMSON_HEAD);
    doc.text(bloque.titulo, 42, y + 14);

    const body =
      bloque.filas.length === 0
        ? [[bloque.vacio, '0', '0.0%', '0', '0']]
        : bloque.filas.map((c) => [
            c.categoria,
            String(c.actas),
            formatearPorcentaje(c.porcentaje),
            String(c.abiertas),
            String(c.cerradas),
          ]);

    autoTable(doc, {
      startY: y + 22,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [[bloque.col0, 'Actas', '% del período', 'Abiertas', 'Cerradas']],
      body,
      styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 4.5 },
      headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 320 },
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });
    y = lastY(doc, y + 60) + 12;
  }

  // Sección 5: Detalle de actas
  if (y > 460) {
    doc.addPage();
    y = 36;
  }
  doc.setFillColor(...SECTION_BG);
  doc.rect(34, y, 774, 20, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...CRIMSON_HEAD);
  doc.text('Detalle de actas', 42, y + 14);

  const actasBody =
    datos.actas.length === 0
      ? [['Sin actas para los filtros seleccionados.', '', '', '', '', '']]
      : datos.actas.map((a) => [
          `${referenciaActa(a)}\n${formatearFechaHora(a.apertura, '—', false)}`,
          a.tipo || 'Sin clasificar',
          prioridadVisible(a.prioridad),
          ESTADO_EMERGENCIA_LABELS[a.estado],
          direccionVisible(a.direccion),
          resultadoVisible(a),
        ]);

  autoTable(doc, {
    startY: y + 22,
    margin: { left: 34, right: 34, bottom: 40 },
    head: [['Acta y apertura', 'Tipo', 'Prioridad', 'Estado', 'Dirección', 'Resultado']],
    body: actasBody,
    styles: { font: 'helvetica', fontSize: 8, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 118 },
      1: { cellWidth: 132 },
      2: { cellWidth: 74 },
      3: { cellWidth: 78 },
      4: { cellWidth: 240 },
      5: { cellWidth: 130 },
    },
  });

  pintarPieDePagina(
    doc,
    'BCBM Systems · Reporte de emergencias · Frecuencia por tipo, prioridad, estado y resultado.',
  );
  return new Uint8Array(doc.output('arraybuffer'));
}

/** 3. PDF Reporte de Equipos y Mantenimiento */
export function generarPdfEquipos(datos: ReporteEquiposDatos): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const corte = formatearFechaHora(datos.generado, '—', true);
  const periodo = `${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...CRIMSON_TITLE);
  doc.text('BCBM · EQUIPOS Y MANTENIMIENTO', 34, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...BODY_TEXT);
  doc.text(`Inventario al ${corte} · Mantenimiento del ${periodo}`, 34, 57);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(datos.resumen, 34, 73);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(datos.planTexto, 34, 87);
  doc.text(
    'Disponibles corresponde únicamente a piezas en estado Operativo sin asignar. El plan incluye revisiones vencidas anteriores.',
    34,
    100,
  );

  let y = 114;

  const secciones: { titulo: string; body: string[][] }[] = [
    {
      titulo: 'Inventario actual',
      body:
        datos.inventario.length === 0
          ? [['Sin equipos registrados.', '', '', '', '']]
          : datos.inventario.map((i) => [
              i.equipo,
              i.categoria,
              i.estado,
              `Total ${i.total}\nAsignadas ${i.asignado}\nDisponibles ${i.disponible}`,
              '',
            ]),
    },
    {
      titulo: 'Dotación por unidad',
      body:
        datos.dotacion.length === 0
          ? [['Sin recursos asignados.', '', '', '', '']]
          : datos.dotacion.map((d) => [d.equipo, `Unidad ${d.unidad}`, '', String(d.cantidad), '']),
    },
    {
      titulo: 'Plan de mantenimiento y vencidos',
      body:
        datos.pendientes.length === 0
          ? [['Sin revisiones pendientes para esta consulta.', '', '', '', '']]
          : datos.pendientes.map((p) => [
              p.equipo,
              p.descripcion,
              p.situacion,
              '',
              formatearFecha(p.proxima),
            ]),
    },
    {
      titulo: 'Historial del período',
      body:
        datos.historial.length === 0
          ? [['Sin revisiones registradas en el período.', '', '', '', '']]
          : datos.historial.map((h) => [
              h.equipo,
              `${h.descripcion}\nRegistró ${h.responsable}`,
              '',
              '',
              formatearFecha(h.fecha),
            ]),
    },
  ];

  for (const sec of secciones) {
    if (y > 475) {
      doc.addPage();
      y = 36;
    }
    doc.setFillColor(...SECTION_BG);
    doc.rect(34, y, 774, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...CRIMSON_HEAD);
    doc.text(sec.titulo, 42, y + 14);

    autoTable(doc, {
      startY: y + 22,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [['Equipo', 'Categoría / detalle', 'Estado', 'Piezas', 'Fecha']],
      body: sec.body,
      styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
      headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 175 },
        1: { cellWidth: 293 },
        2: { cellWidth: 100 },
        3: { cellWidth: 120 },
        4: { cellWidth: 84 },
      },
    });
    y = lastY(doc, y + 60) + 12;
  }

  pintarPieDePagina(
    doc,
    'BCBM Systems · Inventario y mantenimiento · Los valores de inventario representan el corte de consulta.',
  );
  return new Uint8Array(doc.output('arraybuffer'));
}

/** 4. PDF Reporte de Participación del Personal */
export function generarPdfPersonal(
  filas: ReportePersonalFila[],
  desde: string,
  hasta: string,
): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const resumen = resumenPersonal(filas);
  const periodo = `${formatearFecha(desde)} al ${formatearFecha(hasta)}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...CRIMSON_TITLE);
  doc.text('CUERPO DE BOMBEROS · PARTICIPACIÓN DEL PERSONAL', 34, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BODY_TEXT);
  doc.text(`Período: ${periodo}`, 34, 60);

  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(
    `${resumen.texto}\nLas participaciones cuentan una persona por cada salida registrada.`,
    34,
    76,
  );

  const body =
    filas.length === 0
      ? [['Sin participaciones en el período.', '—', '0', '0', '0', '0.0%']]
      : filas.map((f) => [
          f.persona,
          f.organizacion,
          f.emergencias.toLocaleString('es-NI'),
          f.otros_servicios.toLocaleString('es-NI'),
          f.participaciones.toLocaleString('es-NI'),
          formatearPorcentaje(f.porcentaje),
        ]);

  autoTable(doc, {
    startY: 106,
    margin: { left: 34, right: 34, bottom: 40 },
    head: [
      [
        'Bombero o bombera',
        'Compañía y escuadra',
        'Emergencias',
        'Otros servicios',
        'Participaciones',
        '% del total',
      ],
    ],
    body,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 210 },
      1: { cellWidth: 162 },
      2: { halign: 'right', cellWidth: 100 },
      3: { halign: 'right', cellWidth: 105 },
      4: { halign: 'right', cellWidth: 105, fontStyle: 'bold' },
      5: { halign: 'right', cellWidth: 90 },
    },
  });

  pintarPieDePagina(doc, 'BCBM Systems · Participación del personal');
  return new Uint8Array(doc.output('arraybuffer'));
}

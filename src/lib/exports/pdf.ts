import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ESTADO_EMERGENCIA_LABELS } from '@/lib/domain/constants';
import {
  ahoraManaguaIso,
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

const CRIMSON_DARK: [number, number, number] = [101, 26, 33]; // #651A21
const CRIMSON_HEAD: [number, number, number] = [117, 27, 36]; // #751B24
const GOLD_ACCENT: [number, number, number] = [227, 180, 71]; // #E3B447
const SECTION_BG: [number, number, number] = [244, 246, 249]; // #F4F6F9
const KPI_BG: [number, number, number] = [249, 250, 252];
const KPI_BORDER: [number, number, number] = [218, 225, 232];
const FOOT_BG: [number, number, number] = [241, 244, 248];
const MUTED_TEXT: [number, number, number] = [84, 100, 112];
const BODY_TEXT: [number, number, number] = [32, 40, 47];

// A4 horizontal = 841.89 pt; márgenes izq/der = 36 pt -> ancho útil = 769.89 pt
const MARGIN_X = 36;
const CONTENT_W = 768;

let cachedLogoDataUrl: string | null | undefined;

function cargarLogoBase64(): string | null {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  try {
    const p = path.join(process.cwd(), 'public', 'images', 'logo-bcbm.png');
    if (fs.existsSync(p)) {
      const b64 = fs.readFileSync(p).toString('base64');
      cachedLogoDataUrl = `data:image/png;base64,${b64}`;
      return cachedLogoDataUrl;
    }
  } catch {
    // Fallback sin logo si el runtime no expone public/
  }
  cachedLogoDataUrl = null;
  return null;
}

function crearDocumentoA4Horizontal(): jsPDF {
  return new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });
}

function pintarEncabezadoInstitucional(
  doc: jsPDF,
  opts: {
    titulo: string;
    subtitulo: string;
    nota?: string;
    generadoTexto?: string;
  },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  // Franja institucional superior
  doc.setFillColor(...CRIMSON_DARK);
  doc.rect(0, 0, pageWidth, 8, 'F');
  doc.setFillColor(...GOLD_ACCENT);
  doc.rect(0, 8, pageWidth, 2.5, 'F');

  const logo = cargarLogoBase64();
  const textX = logo ? MARGIN_X + 46 : MARGIN_X;
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', MARGIN_X, 20, 38, 38);
    } catch {
      // Ignorar fallo de imagen
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA · SISTEMA DE CABINA', textX, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...CRIMSON_DARK);
  doc.text(opts.titulo, textX, 49);

  const fechaEmision =
    opts.generadoTexto ?? `Emitido: ${formatearFechaHora(ahoraManaguaIso(), '—', false)}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(fechaEmision, MARGIN_X + CONTENT_W, 31, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...BODY_TEXT);
  doc.text(opts.subtitulo, textX, 64);

  let y = 74;
  if (opts.nota) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    const lines = doc.splitTextToSize(opts.nota, CONTENT_W);
    doc.text(lines, MARGIN_X, y + 6);
    y += lines.length * 10 + 10;
  }

  doc.setDrawColor(...KPI_BORDER);
  doc.line(MARGIN_X, y, MARGIN_X + CONTENT_W, y);
  return y + 10;
}

function pintarKpis(
  doc: jsPDF,
  startY: number,
  kpis: { etiqueta: string; valor: string; acento?: [number, number, number] }[],
): number {
  const gap = 8;
  const count = kpis.length;
  const boxW = (CONTENT_W - gap * (count - 1)) / count;
  const boxH = 40;

  kpis.forEach((k, idx) => {
    const x = MARGIN_X + idx * (boxW + gap);
    doc.setFillColor(...KPI_BG);
    doc.setDrawColor(...KPI_BORDER);
    doc.roundedRect(x, startY, boxW, boxH, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(k.etiqueta.toUpperCase(), x + 8, startY + 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    const col = k.acento ?? BODY_TEXT;
    doc.setTextColor(...col);
    doc.text(k.valor, x + 8, startY + 31);
  });

  return startY + boxH + 14;
}

function pintarTituloSeccion(doc: jsPDF, y: number, titulo: string, subtexto?: string): number {
  let curY = y;
  if (curY > 485) {
    doc.addPage();
    curY = 34;
  }
  doc.setFillColor(...SECTION_BG);
  doc.rect(MARGIN_X, curY, CONTENT_W, 21, 'F');
  doc.setFillColor(...CRIMSON_DARK);
  doc.rect(MARGIN_X, curY, 4, 21, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...CRIMSON_DARK);
  doc.text(titulo, MARGIN_X + 11, curY + 14);

  if (subtexto) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(subtexto, MARGIN_X + CONTENT_W - 8, curY + 14, { align: 'right' });
  }
  return curY + 24;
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
    doc.setDrawColor(224, 229, 235);
    doc.line(MARGIN_X, pageHeight - 28, pageWidth - MARGIN_X, pageHeight - 28);
    doc.text(textoIzquierdo, MARGIN_X, pageHeight - 15);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - MARGIN_X, pageHeight - 15, {
      align: 'right',
    });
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

  let y = pintarEncabezadoInstitucional(doc, {
    titulo: 'REPORTE CONSOLIDADO DE CABINA',
    subtitulo: `Período consultado: ${periodo}`,
    nota: 'Criterio temporal: actas por fecha de apertura; salidas y participaciones por fecha de salida. En Emergencias el % se calcula sobre actas del período; en Unidades y Personal, dentro de cada unidad o persona.',
  });

  y = pintarKpis(doc, y, [
    { etiqueta: 'Actas registradas', valor: resumen.actas.toLocaleString('es-NI'), acento: CRIMSON_DARK },
    { etiqueta: 'Salidas emergencias', valor: resumen.salidasEmergencia.toLocaleString('es-NI') },
    { etiqueta: 'Otros servicios', valor: resumen.salidasOtros.toLocaleString('es-NI') },
    { etiqueta: 'Unidades movilizadas', valor: resumen.unidades.toLocaleString('es-NI') },
    { etiqueta: 'Personal participante', valor: resumen.personas.toLocaleString('es-NI') },
    { etiqueta: 'Participaciones', valor: resumen.participaciones.toLocaleString('es-NI') },
  ]);

  // 1) UNIDADES (separando unidades activas de inactivas para máxima claridad)
  const unidadesAll = filas.filter((f) => f.seccion === 'Unidades');
  const unidadesActivas = unidadesAll.filter((f) => f.cantidad > 0);
  const unidadesInactivas = Array.from(
    new Set(unidadesAll.filter((f) => f.cantidad === 0).map((f) => f.grupo)),
  );
  const totalSalidasUnidades = unidadesActivas.reduce((s, f) => s + f.cantidad, 0);

  y = pintarTituloSeccion(
    doc,
    y,
    '1. Desglose de Unidades Movilizadas',
    `${resumen.unidades} unidades · ${totalSalidasUnidades} salidas totales`,
  );
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Unidad', 'Actividad realizada', 'Salidas', 'Total unidad', '% de la unidad']],
    body:
      unidadesActivas.length === 0
        ? [['Sin salidas de unidades en el período', '—', '0', '0', '0.0%']]
        : unidadesActivas.map((f) => [
            f.grupo,
            f.tipo,
            f.cantidad.toLocaleString('es-NI'),
            f.total.toLocaleString('es-NI'),
            formatearPorcentaje(f.porcentaje),
          ]),
    foot:
      unidadesActivas.length > 0
        ? [
            [
              `TOTAL (${resumen.unidades} unidades)`,
              'Salidas de emergencias y otros servicios',
              totalSalidasUnidades.toLocaleString('es-NI'),
              totalSalidasUnidades.toLocaleString('es-NI'),
              '—',
            ],
          ]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 120, fontStyle: 'bold' },
      1: { cellWidth: 338 },
      2: { halign: 'right', cellWidth: 90 },
      3: { halign: 'right', cellWidth: 110, fontStyle: 'bold' },
      4: { halign: 'right', cellWidth: 110 },
    },
  });
  y = lastY(doc, y + 60) + 6;

  if (unidadesInactivas.length > 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    const inactLines = doc.splitTextToSize(
      `Unidades sin salidas en el período (${unidadesInactivas.length}): ${unidadesInactivas.join(', ')}.`,
      CONTENT_W,
    );
    doc.text(inactLines, MARGIN_X, y + 8);
    y += inactLines.length * 10 + 10;
  } else {
    y += 8;
  }

  // 2) EMERGENCIAS
  const emergenciasRows = filas.filter((f) => f.seccion === 'Emergencias');
  y = pintarTituloSeccion(
    doc,
    y,
    '2. Emergencias por Tipo',
    `${resumen.actas} actas registradas en el período`,
  );
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Tipo de emergencia', 'Actas registradas', '% del período']],
    body:
      emergenciasRows.length === 0
        ? [['Sin actas de emergencia en el período', '0', '0.0%']]
        : emergenciasRows.map((f) => [
            f.grupo,
            f.cantidad.toLocaleString('es-NI'),
            formatearPorcentaje(f.porcentaje),
          ]),
    foot:
      emergenciasRows.length > 0
        ? [['TOTAL DEL PERÍODO', resumen.actas.toLocaleString('es-NI'), '100.0%']]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 488, fontStyle: 'bold' },
      1: { halign: 'right', cellWidth: 140 },
      2: { halign: 'right', cellWidth: 140, fontStyle: 'bold' },
    },
  });
  y = lastY(doc, y + 60) + 14;

  // 3) PERSONAL
  const personalRows = filas.filter((f) => f.seccion === 'Personal');
  y = pintarTituloSeccion(
    doc,
    y,
    '3. Participación del Personal por Actividad',
    `${resumen.personas} personas · ${resumen.participaciones} participaciones`,
  );
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Bombero / Bombera', 'Actividad realizada', 'Participaciones', 'Total persona', '% de la persona']],
    body:
      personalRows.length === 0
        ? [['Sin participaciones del personal en el período', '—', '0', '0', '0.0%']]
        : personalRows.map((f) => [
            f.grupo,
            f.tipo,
            f.cantidad.toLocaleString('es-NI'),
            f.total.toLocaleString('es-NI'),
            formatearPorcentaje(f.porcentaje),
          ]),
    foot:
      personalRows.length > 0
        ? [
            [
              `TOTAL (${resumen.personas} personas)`,
              'Participaciones registradas en salidas',
              resumen.participaciones.toLocaleString('es-NI'),
              resumen.participaciones.toLocaleString('es-NI'),
              '—',
            ],
          ]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 210, fontStyle: 'bold' },
      1: { cellWidth: 248 },
      2: { halign: 'right', cellWidth: 100 },
      3: { halign: 'right', cellWidth: 105, fontStyle: 'bold' },
      4: { halign: 'right', cellWidth: 105 },
    },
  });

  pintarPieDePagina(doc, 'Benemérito Cuerpo de Bomberos de Managua · Reporte Consolidado de Cabina');
  return new Uint8Array(doc.output('arraybuffer'));
}

/** 2. PDF Reporte de Emergencias */
export function generarPdfEmergencias(datos: ReporteEmergenciasDatos): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const periodo = `${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}`;
  const filtros = `Tipo: ${datos.tipoFiltro} · Prioridad: ${datos.prioridadFiltro} · Estado: ${datos.estadoFiltro}`;

  let y = pintarEncabezadoInstitucional(doc, {
    titulo: 'REPORTE DE EMERGENCIAS',
    subtitulo: `Período: ${periodo}  |  ${filtros}`,
    nota: `${datos.frecuencia} · ${datos.pendientesTexto}`,
    generadoTexto: `Corte: ${formatearFechaHora(datos.generado, '—', false)}`,
  });

  const tasaCierre = datos.total > 0 ? formatearPorcentaje(datos.cerradas / datos.total) : '0.0%';
  y = pintarKpis(doc, y, [
    { etiqueta: 'Actas del período', valor: String(datos.total), acento: CRIMSON_DARK },
    { etiqueta: 'Siguen abiertas', valor: String(datos.abiertas), acento: [184, 36, 44] },
    { etiqueta: 'Cerradas', valor: `${datos.cerradas} (${tasaCierre})`, acento: [31, 107, 64] },
    { etiqueta: 'Abiertas anteriores', valor: String(datos.abiertasAnteriores) },
  ]);

  const tablasConteo: {
    titulo: string;
    col0: string;
    filas: ReporteEmergenciasDatos['porTipo'];
    vacio: string;
  }[] = [
    {
      titulo: '1. Emergencias por tipo',
      col0: 'Tipo de emergencia',
      filas: datos.porTipo,
      vacio: 'Sin actas en el período.',
    },
    { titulo: '2. Actas por prioridad', col0: 'Prioridad', filas: datos.porPrioridad, vacio: 'Sin registros.' },
    { titulo: '3. Actas por estado', col0: 'Estado', filas: datos.porEstado, vacio: 'Sin registros.' },
    { titulo: '4. Actas por resultado', col0: 'Resultado', filas: datos.porResultado, vacio: 'Sin registros.' },
  ];

  for (const bloque of tablasConteo) {
    y = pintarTituloSeccion(doc, y, bloque.titulo);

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
      startY: y,
      tableWidth: CONTENT_W,
      margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
      head: [[bloque.col0, 'Actas', '% del período', 'Abiertas', 'Cerradas']],
      body,
      foot:
        datos.total > 0
          ? [['TOTAL', String(datos.total), '100.0%', String(datos.abiertas), String(datos.cerradas)]]
          : undefined,
      styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 4.5 },
      headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
      footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles: {
        0: { cellWidth: 348, fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 95 },
        2: { halign: 'right', cellWidth: 115 },
        3: { halign: 'right', cellWidth: 105 },
        4: { halign: 'right', cellWidth: 105 },
      },
    });
    y = lastY(doc, y + 60) + 12;
  }

  // Sección 5: Detalle de actas
  y = pintarTituloSeccion(doc, y, '5. Detalle cronológico de actas', `${datos.actas.length} registros`);

  const actasBody =
    datos.actas.length === 0
      ? [['Sin actas para los filtros seleccionados.', '', '', '', '', '']]
      : datos.actas.map((a) => [
          `${referenciaActa(a)}\n${formatearFechaHora(a.apertura, '—', false)}`,
          a.tipo || 'Sin clasificar',
          prioridadVisible(a.prioridad),
          ESTADO_EMERGENCIA_LABELS[a.estado],
          direccionVisible(a.direccion),
          a.cierre
            ? `${resultadoVisible(a)}\nCierre: ${formatearFechaHora(a.cierre, '—', false)}`
            : resultadoVisible(a),
        ]);

  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Acta y apertura', 'Tipo', 'Prioridad', 'Estado', 'Dirección', 'Resultado y cierre']],
    body: actasBody,
    styles: { font: 'helvetica', fontSize: 8, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 112, fontStyle: 'bold' },
      1: { cellWidth: 126 },
      2: { cellWidth: 72 },
      3: { cellWidth: 76 },
      4: { cellWidth: 232 },
      5: { cellWidth: 150 },
    },
  });

  pintarPieDePagina(
    doc,
    'Benemérito Cuerpo de Bomberos de Managua · Reporte de Emergencias · Frecuencia por tipo, prioridad, estado y resultado.',
  );
  return new Uint8Array(doc.output('arraybuffer'));
}

/** 3. PDF Reporte de Equipos y Mantenimiento */
export function generarPdfEquipos(datos: ReporteEquiposDatos): Uint8Array {
  const doc = crearDocumentoA4Horizontal();
  const corte = formatearFechaHora(datos.generado, '—', true);
  const periodo = `${formatearFecha(datos.desde)} al ${formatearFecha(datos.hasta)}`;

  let y = pintarEncabezadoInstitucional(doc, {
    titulo: 'REPORTE DE EQUIPOS Y MANTENIMIENTO',
    subtitulo: `Inventario al ${corte}  |  Plan de mantenimiento: ${periodo}`,
    nota: 'Disponibles corresponde únicamente a piezas en estado Operativo sin asignar a unidades. El plan incluye revisiones vencidas de fechas anteriores usando la última programación por equipo.',
  });

  y = pintarKpis(doc, y, [
    { etiqueta: 'Piezas totales', valor: datos.totalPiezas.toLocaleString('es-NI') },
    { etiqueta: 'Asignadas', valor: datos.asignadoPiezas.toLocaleString('es-NI') },
    { etiqueta: 'Disponibles', valor: datos.disponiblePiezas.toLocaleString('es-NI'), acento: [31, 107, 64] },
    { etiqueta: 'En reparación', valor: datos.reparacionPiezas.toLocaleString('es-NI'), acento: [180, 105, 14] },
    { etiqueta: 'Rev. vencidas', valor: String(datos.vencidosCount), acento: datos.vencidosCount > 0 ? [184, 36, 44] : [31, 107, 64] },
  ]);

  // 1. Inventario actual
  y = pintarTituloSeccion(doc, y, '1. Inventario actual de equipos', `${datos.inventario.length} registros`);
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Equipo', 'Categoría', 'Estado', 'Total', 'Asignadas', 'Disponibles']],
    body:
      datos.inventario.length === 0
        ? [['Sin equipos registrados.', '—', '—', '0', '0', '0']]
        : datos.inventario.map((i) => [
            i.equipo,
            i.categoria,
            i.estado,
            String(i.total),
            String(i.asignado),
            String(i.disponible),
          ]),
    foot:
      datos.inventario.length > 0
        ? [
            [
              'TOTAL INVENTARIO',
              `${datos.reparacionPiezas} rep. · ${datos.bajaPiezas} baja`,
              '—',
              String(datos.totalPiezas),
              String(datos.asignadoPiezas),
              String(datos.disponiblePiezas),
            ],
          ]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 238, fontStyle: 'bold' },
      1: { cellWidth: 160 },
      2: { cellWidth: 110 },
      3: { halign: 'right', cellWidth: 85 },
      4: { halign: 'right', cellWidth: 85 },
      5: { halign: 'right', cellWidth: 90, fontStyle: 'bold' },
    },
  });
  y = lastY(doc, y + 60) + 12;

  // 2. Dotación por unidad
  const totalDotacion = datos.dotacion.reduce((s, d) => s + Number(d.cantidad), 0);
  y = pintarTituloSeccion(doc, y, '2. Dotación asignada por unidad', `${datos.dotacion.length} asignaciones`);
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Unidad', 'Equipo a bordo', 'Piezas asignadas']],
    body:
      datos.dotacion.length === 0
        ? [['—', 'Sin recursos asignados a unidades.', '0']]
        : datos.dotacion.map((d) => [d.unidad, d.equipo, String(d.cantidad)]),
    foot:
      datos.dotacion.length > 0
        ? [['TOTAL DOTACIÓN', `${datos.dotacion.length} asignaciones`, String(totalDotacion)]]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 130, fontStyle: 'bold' },
      1: { cellWidth: 508 },
      2: { halign: 'right', cellWidth: 130, fontStyle: 'bold' },
    },
  });
  y = lastY(doc, y + 60) + 12;

  // 3. Plan de mantenimiento y vencidos
  y = pintarTituloSeccion(
    doc,
    y,
    '3. Plan de mantenimiento y revisiones vencidas',
    `${datos.pendientes.length} pendientes · ${datos.vencidosCount} vencidas`,
  );
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Equipo', 'Última revisión', 'Próxima revisión', 'Situación', 'Descripción', 'Registró']],
    body:
      datos.pendientes.length === 0
        ? [['Sin revisiones pendientes para esta consulta.', '—', '—', '—', '—', '—']]
        : datos.pendientes.map((p) => [
            p.equipo,
            formatearFecha(p.fecha),
            formatearFecha(p.proxima),
            p.situacion,
            p.descripcion,
            p.responsable,
          ]),
    styles: { font: 'helvetica', fontSize: 8, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 155, fontStyle: 'bold' },
      1: { cellWidth: 82 },
      2: { cellWidth: 82, fontStyle: 'bold' },
      3: { cellWidth: 80 },
      4: { cellWidth: 279 },
      5: { cellWidth: 90 },
    },
  });
  y = lastY(doc, y + 60) + 12;

  // 4. Historial del período
  y = pintarTituloSeccion(
    doc,
    y,
    '4. Historial de mantenimiento ejecutado en el período',
    `${datos.historial.length} revisiones`,
  );
  autoTable(doc, {
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [['Equipo', 'Fecha revisión', 'Próxima revisión', 'Descripción', 'Registró']],
    body:
      datos.historial.length === 0
        ? [['Sin revisiones registradas en el período.', '—', '—', '—', '—']]
        : datos.historial.map((h) => [
            h.equipo,
            formatearFecha(h.fecha),
            formatearFecha(h.proxima),
            h.descripcion,
            h.responsable,
          ]),
    styles: { font: 'helvetica', fontSize: 8, textColor: BODY_TEXT, cellPadding: 4.5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 170, fontStyle: 'bold' },
      1: { cellWidth: 90 },
      2: { cellWidth: 90 },
      3: { cellWidth: 320 },
      4: { cellWidth: 98 },
    },
  });

  pintarPieDePagina(
    doc,
    'Benemérito Cuerpo de Bomberos de Managua · Inventario y Mantenimiento · Corte de consulta en tiempo real.',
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

  let y = pintarEncabezadoInstitucional(doc, {
    titulo: 'REPORTE DE PARTICIPACIÓN DEL PERSONAL',
    subtitulo: `Período consultado: ${periodo}`,
    nota: 'Cada bombero o bombera se contabiliza una sola vez por salida registrada en el período (sin duplicar si fue operador y jefe).',
  });

  y = pintarKpis(doc, y, [
    { etiqueta: 'Personal participante', valor: resumen.personas.toLocaleString('es-NI'), acento: CRIMSON_DARK },
    { etiqueta: 'Total participaciones', valor: resumen.participaciones.toLocaleString('es-NI') },
    { etiqueta: 'En emergencias', valor: resumen.emergencias.toLocaleString('es-NI'), acento: [184, 36, 44] },
    { etiqueta: 'En otros servicios', valor: resumen.otrosServicios.toLocaleString('es-NI'), acento: [29, 78, 216] },
  ]);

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
    startY: y,
    tableWidth: CONTENT_W,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 38 },
    head: [
      [
        'Bombero / Bombera',
        'Compañía y escuadra',
        'Emergencias',
        'Otros servicios',
        'Participaciones',
        '% del total',
      ],
    ],
    body,
    foot:
      filas.length > 0
        ? [
            [
              `TOTAL (${resumen.personas} personas)`,
              '—',
              resumen.emergencias.toLocaleString('es-NI'),
              resumen.otrosServicios.toLocaleString('es-NI'),
              resumen.participaciones.toLocaleString('es-NI'),
              '100.0%',
            ],
          ]
        : undefined,
    styles: { font: 'helvetica', fontSize: 8.5, textColor: BODY_TEXT, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: CRIMSON_HEAD, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: FOOT_BG, textColor: BODY_TEXT, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 205, fontStyle: 'bold' },
      1: { cellWidth: 173 },
      2: { halign: 'right', cellWidth: 95 },
      3: { halign: 'right', cellWidth: 100 },
      4: { halign: 'right', cellWidth: 105, fontStyle: 'bold' },
      5: { halign: 'right', cellWidth: 90 },
    },
  });

  pintarPieDePagina(doc, 'Benemérito Cuerpo de Bomberos de Managua · Participación del Personal');
  return new Uint8Array(doc.output('arraybuffer'));
}

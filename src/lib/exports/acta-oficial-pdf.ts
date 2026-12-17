import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ESTADO_EMERGENCIA_LABELS,
  PRIORIDAD_LABELS,
  RESULTADO_LABELS,
} from '@/lib/domain/constants';
import { ahoraManaguaIso, formatearFechaHora } from '@/lib/domain/datetime';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import type { EmergenciaRow } from '@/lib/domain/types';

const CRIMSON: [number, number, number] = [101, 26, 33];
const GOLD: [number, number, number] = [227, 180, 71];
const INK: [number, number, number] = [32, 40, 47];
const MUTED: [number, number, number] = [95, 108, 118];

export interface EvidenciaResumenPdf {
  nombre_archivo: string;
  descripcion: string | null;
  subido_en: string;
  subido_por_username: string;
}

/**
 * Genera el Acta Oficial Individual en formato A4 vertical con encabezado institucional
 * del BCBM, datos legales/técnicos, detalle de unidades y tripulación, evidencias y
 * bloques de firma (Operador de Cabina, Jefe de Turno, Comandancia).
 */
export function generarActaOficialPdf(
  acta: EmergenciaRow,
  evidencias: EvidenciaResumenPdf[] = [],
): Buffer {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 38;
  const contentW = pageW - margin * 2;
  const actaRef = acta.numero_acta?.trim() ? acta.numero_acta : `#${acta.id}`;

  // Encabezado institucional
  doc.setFillColor(...CRIMSON);
  doc.rect(0, 0, pageW, 74, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 74, pageW, 3.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA', margin, 29);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('ACTA OFICIAL DE ATENCIÓN DE EMERGENCIA · CABINA DE DESPACHO', margin, 47);
  doc.setFontSize(8);
  doc.setTextColor(235, 210, 212);
  doc.text(`Emitido: ${formatearFechaHora(ahoraManaguaIso())} (America/Managua)`, margin, 62);

  // Recuadro N.° de acta a la derecha
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(pageW - margin - 125, 16, 125, 42, 4, 4, 'F');
  doc.setTextColor(...CRIMSON);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('N.° DE ACTA', pageW - margin - 62.5, 30, { align: 'center' });
  doc.setFontSize(13);
  doc.text(actaRef, pageW - margin - 62.5, 49, { align: 'center' });

  let y = 94;

  const seccionTitulo = (titulo: string) => {
    if (y > pageH - 120) {
      doc.addPage();
      y = 44;
    }
    doc.setFillColor(245, 247, 249);
    doc.rect(margin, y, contentW, 18, 'F');
    doc.setDrawColor(...CRIMSON);
    doc.setLineWidth(2);
    doc.line(margin, y, margin, y + 18);
    doc.setTextColor(...CRIMSON);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(titulo, margin + 8, y + 12.5);
    y += 24;
  };

  // 1. Identificación del incidente
  seccionTitulo('1. DATOS GENERALES DEL INCIDENTE');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 4.5, textColor: INK, lineColor: [220, 226, 232] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [250, 251, 252], cellWidth: 105 },
      1: { cellWidth: contentW / 2 - 105 },
      2: { fontStyle: 'bold', fillColor: [250, 251, 252], cellWidth: 105 },
      3: { cellWidth: contentW / 2 - 105 },
    },
    body: [
      [
        'Tipo de emergencia',
        acta.tipo_nombre || 'Sin clasificar',
        'Estado / Resultado',
        `${ESTADO_EMERGENCIA_LABELS[acta.estado]}${acta.resultado ? ` · ${RESULTADO_LABELS[acta.resultado]}` : ''}`,
      ],
      [
        'Fecha y hora apertura',
        formatearFechaHora(acta.fecha_hora),
        'Fecha y hora cierre',
        formatearFechaHora(acta.fecha_cierre, 'Abierta'),
      ],
      [
        'Prioridad',
        acta.prioridad ? PRIORIDAD_LABELS[acta.prioridad] : 'Sin definir',
        'Escuadra',
        acta.escuadra || 'Sin especificar',
      ],
      [
        'Solicitante',
        acta.solicitante || 'No registrado',
        'Teléfono',
        acta.telefono || 'No registrado',
      ],
      [
        'Dirección / Lugar',
        { content: acta.direccion || 'Sin dirección especificada', colSpan: 3 },
      ],
      [
        'Coordenadas GPS',
        acta.latitud !== null && acta.longitud !== null
          ? `${acta.latitud.toFixed(6)}, ${acta.longitud.toFixed(6)}`
          : 'No georreferenciada',
        'Registrado por',
        acta.registrado_por_username || `#${acta.registrado_por}`,
      ],
    ],
  });
  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 100;
  y += 12;

  // 2. Datos legales, afectados y atención prehospitalaria
  seccionTitulo('2. DATOS TÉCNICOS, AFECTADOS Y TRASLADO HOSPITALARIO');
  const hospInfo = acta.hospital_codigo
    ? HOSPITALES_MANAGUA.find((h) => h.codigo === acta.hospital_codigo)
    : null;
  const hospTexto = acta.hospital_codigo
    ? `${acta.hospital_codigo} — ${hospInfo?.nombre ?? ''}${acta.hospital_detalle ? ` (${acta.hospital_detalle})` : ''}`
    : 'Sin traslado / No aplica';

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 4.5, textColor: INK, lineColor: [220, 226, 232] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [250, 251, 252], cellWidth: 118 },
      1: { cellWidth: contentW / 2 - 118 },
      2: { fontStyle: 'bold', fillColor: [250, 251, 252], cellWidth: 118 },
      3: { cellWidth: contentW / 2 - 118 },
    },
    body: [
      [
        'Propietario / Afectado',
        acta.afectado_nombre || 'No especificado',
        'Cédula / ID',
        acta.afectado_cedula || 'No registrada',
      ],
      [
        'Personas atendidas',
        String(acta.personas_atendidas ?? 0),
        'Lesionadas',
        String(acta.personas_lesionadas ?? 0),
      ],
      [
        'Evacuadas',
        String(acta.personas_evacuadas ?? 0),
        'Fallecidas',
        String(acta.personas_fallecidas ?? 0),
      ],
      [
        'Traslado / Código H',
        { content: hospTexto, colSpan: 3 },
      ],
      [
        'Causa probable',
        { content: acta.causa_probable || 'Por determinar / No especificada', colSpan: 3 },
      ],
      [
        'Daños estimados',
        { content: acta.danos_estimados || 'Sin valoración registrada', colSpan: 3 },
      ],
      [
        'Instituciones de apoyo',
        { content: acta.instituciones_apoyo || 'Ninguna registrada', colSpan: 3 },
      ],
    ],
  });
  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 110;
  y += 12;

  // 3. Relato inicial e informe final
  seccionTitulo('3. DESCRIPCIÓN INICIAL E INFORME FINAL');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 5, textColor: INK, lineColor: [220, 226, 232] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [250, 251, 252], cellWidth: 118 },
    },
    body: [
      ['Descripción inicial (llamada)', acta.descripcion || 'Sin descripción inicial'],
      ['Informe final de cierre', acta.descripcion_final || 'Pendiente de cierre'],
    ],
  });
  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
  y += 12;

  // 4. Unidades despachadas y tripulación
  seccionTitulo('4. UNIDADES DESPACHADAS, HORARIOS Y TRIPULACIÓN');
  const salidas = acta.salidas ?? [];
  if (salidas.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text('Esta emergencia no registra salidas de unidades despachadas.', margin + 4, y + 6);
    y += 20;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      headStyles: { fillColor: CRIMSON, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      styles: { fontSize: 7.8, cellPadding: 4, textColor: INK, lineColor: [220, 226, 232] },
      head: [['Unidad', 'Salida', 'Llegada', 'Retorno', 'Operador / Jefe', 'Tripulación']],
      body: salidas.map((s) => [
        s.unidad_codigo,
        formatearFechaHora(s.salida, '—', false),
        formatearFechaHora(s.llegada, 'Pendiente', false),
        formatearFechaHora(s.retorno, 'Pendiente', false),
        `${s.operador.nombre}${s.jefe ? `\nJefe: ${s.jefe.nombre}` : ''}`,
        s.participantes.map((p) => p.nombre).join(', '),
      ]),
    });
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
    y += 12;
  }

  // 5. Evidencias adjuntas registradas (si existen)
  if (evidencias.length > 0) {
    seccionTitulo(`5. EVIDENCIAS ADJUNTAS EN EXPEDIENTE (${evidencias.length})`);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      headStyles: { fillColor: [70, 85, 96], textColor: 255, fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 4, textColor: INK },
      head: [['Archivo', 'Descripción', 'Fecha', 'Subido por']],
      body: evidencias.map((ev) => [
        ev.nombre_archivo,
        ev.descripcion || '—',
        formatearFechaHora(ev.subido_en, '—', false),
        ev.subido_por_username,
      ]),
    });
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 50;
    y += 14;
  }

  // Bloque de 3 firmas oficiales
  if (y > pageH - 115) {
    doc.addPage();
    y = 60;
  } else {
    y = Math.max(y + 18, pageH - 115);
  }

  const colW = (contentW - 24) / 3;
  const firmas = [
    {
      cargo: 'Operador de Cabina',
      nombre: acta.registrado_por_username || '______________________',
    },
    {
      cargo: 'Jefe de Turno',
      nombre: acta.jefe_turno_nombre || '______________________',
    },
    {
      cargo: 'Comandancia / Vo. Bo.',
      nombre: 'Benemérito Cuerpo de Bomberos',
    },
  ];

  firmas.forEach((f, idx) => {
    const x = margin + idx * (colW + 12);
    doc.setDrawColor(120, 132, 142);
    doc.setLineWidth(0.8);
    doc.line(x + 8, y + 36, x + colW - 8, y + 36);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(f.cargo, x + colW / 2, y + 48, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(f.nombre, x + colW / 2, y + 59, { align: 'center' });
  });

  // Pie de página en todas las hojas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      `BCBM Systems · Acta Oficial ${actaRef} · Documento institucional de respaldo`,
      margin,
      pageH - 18,
    );
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 18, { align: 'right' });
  }

  return Buffer.from(doc.output('arraybuffer'));
}

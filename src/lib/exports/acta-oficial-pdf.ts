import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calcularGlasgow,
  crearDatosAmbulancia,
  crearDatosIncendios,
  crearDatosOtrasEmergencias,
  EXTREMIDAD_AMPUTADA_LABELS,
  sugerirFormatoActa,
  TIPO_MARCA_LESION_META,
  type ActaAmbulanciaDatos,
  type ActaIncendiosDatos,
  type ActaOtrasEmergenciasDatos,
  type FormatoActaOficial,
} from '@/lib/domain/actas-oficiales';
import { ahoraManaguaIso, formatearFecha, formatearFechaHora } from '@/lib/domain/datetime';
import { HOSPITALES_MANAGUA } from '@/lib/domain/hospitales-managua';
import type { EmergenciaRow } from '@/lib/domain/types';

const CRIMSON: [number, number, number] = [101, 26, 33];
const INK: [number, number, number] = [28, 36, 43];
const MUTED: [number, number, number] = [90, 102, 112];
const BORDER: [number, number, number] = [205, 212, 218];
const LIGHT_BG: [number, number, number] = [246, 248, 250];

export interface EvidenciaResumenPdf {
  nombre_archivo: string;
  descripcion: string | null;
  subido_en: string;
  subido_por_username: string;
}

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
    // Fallback sin imagen si el runtime no expone public/
  }
  cachedLogoDataUrl = null;
  return null;
}

function chk(val: boolean): string {
  return val ? '[X]' : '[ ]';
}

function estamparFirmaPng(
  doc: jsPDF,
  dataUrl: string | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) return;
  try {
    doc.addImage(dataUrl, 'PNG', x, y, w, h);
  } catch {
    // Si una firma está dañada o vacía, conservar la línea impresa
  }
}

function v(val: string | number | null | undefined, fallback = '—'): string {
  const s = String(val ?? '').trim();
  return s || fallback;
}

function horaCorta(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = iso.match(/T?(\d{2}:\d{2})/);
  return m ? m[1] : iso;
}

function tiemposSalidaPrincipal(acta: EmergenciaRow): {
  fecha: string;
  hSalida: string;
  hLlegada: string;
  hEntrada: string;
} {
  const salidas = acta.salidas ?? [];
  const primera = salidas[0];
  return {
    fecha: formatearFecha(acta.fecha_hora),
    hSalida: horaCorta(primera?.salida),
    hLlegada: horaCorta(primera?.llegada),
    hEntrada: horaCorta(primera?.retorno ?? acta.fecha_cierre),
  };
}

function dibujarEncabezadoOficial(
  doc: jsPDF,
  opts: {
    subtituloUnidad?: string;
    correlativo?: string;
    banderaJapon?: boolean;
    tituloSeccion?: string;
  },
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 34;
  const logo = cargarLogoBase64();

  if (logo) {
    try {
      doc.addImage(logo, 'PNG', margin, 22, 46, 46);
    } catch {
      // noop
    }
  }

  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA', pageW / 2, 34, { align: 'center' });
  doc.setFontSize(9);
  doc.setTextColor(...CRIMSON);
  doc.text('DISCIPLINA - HONOR - ABNEGACIÓN', pageW / 2, 47, { align: 'center' });

  let y = 59;
  if (opts.subtituloUnidad) {
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(opts.subtituloUnidad, pageW / 2, y, { align: 'center' });
    y += 12;
  }
  if (opts.tituloSeccion) {
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(opts.tituloSeccion, pageW / 2, y, { align: 'center' });
    y += 10;
  }

  // Bandera de Japón ("Colaboración del Pueblo Japonés") en formato M-20
  if (opts.banderaJapon) {
    const fx = pageW - margin - 52;
    const fy = 22;
    doc.setDrawColor(120, 120, 120);
    doc.setFillColor(255, 255, 255);
    doc.rect(fx, fy, 46, 28, 'FD');
    doc.setFillColor(188, 0, 45);
    doc.circle(fx + 23, fy + 14, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...INK);
    doc.text('Colaboración del', fx + 23, fy + 36, { align: 'center' });
    doc.text('Pueblo Japonés', fx + 23, fy + 43, { align: 'center' });
  }

  if (opts.correlativo) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(184, 36, 44);
    const rx = opts.banderaJapon ? pageW - margin - 62 : pageW - margin;
    doc.text(`N° ${opts.correlativo}`, rx, 61, { align: 'right' });
  }

  const lineY = Math.max(y + 4, 72);
  doc.setDrawColor(...CRIMSON);
  doc.setLineWidth(1.2);
  doc.line(margin, lineY, pageW - margin, lineY);
  doc.setLineWidth(0.5);
  return lineY + 10;
}

function seccionTitulo(doc: jsPDF, titulo: string, y: number, margin: number, contentW: number): number {
  doc.setFillColor(...CRIMSON);
  doc.rect(margin, y, contentW, 15, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(titulo.toUpperCase(), margin + 6, y + 10.5);
  return y + 18;
}

function getLastY(doc: jsPDF, fallback: number): number {
  const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof last === 'number' ? last : fallback;
}

function ensureSpace(doc: jsPDF, y: number, needed: number, headerOpts: Parameters<typeof dibujarEncabezadoOficial>[1]): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y + needed <= pageH - 36) return y;
  doc.addPage();
  return dibujarEncabezadoOficial(doc, headerOpts);
}

function piePaginas(doc: jsPDF, actaRef: string, formatoLabel: string) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 34;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(
      `BCBM Managua · ${formatoLabel} · Acta ${actaRef} · Emitido ${formatearFechaHora(ahoraManaguaIso(), '—', false)}`,
      margin,
      pageH - 16,
    );
    doc.text(`Página ${i} de ${totalPages}`, pageW - margin, pageH - 16, { align: 'right' });
  }
}

// =====================================================================
// FORMATOS 1 y 2: AMBULANCIA M-20 y AMBULANCIA M-19
// =====================================================================
function renderActaAmbulancia(
  doc: jsPDF,
  acta: EmergenciaRow,
  formato: 'AMBULANCIA_M20' | 'AMBULANCIA_M19',
  datos: ActaAmbulanciaDatos,
  evidencias: EvidenciaResumenPdf[],
) {
  const esM20 = formato === 'AMBULANCIA_M20';
  const margin = 34;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  const tiempos = tiemposSalidaPrincipal(acta);
  const actaRef = acta.numero_acta?.trim() || `#${acta.id}`;
  const headerOpts = {
    subtituloUnidad: esM20 ? 'UNIDAD M-20' : 'UNIDAD M-19',
    correlativo: datos.correlativo || undefined,
    banderaJapon: esM20,
  };

  // ---------- CARA 1 (ANVERSO) ----------
  let y = dibujarEncabezadoOficial(doc, headerOpts);

  // Casillas superiores: Accidente de tránsito | Emergencias médicas | Atención prehospitalaria
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text(
    `${chk(datos.categoria_transito)} ACCIDENTE DE TRÁNSITO      ${chk(datos.categoria_medica)} EMERGENCIAS MÉDICAS      ${chk(datos.categoria_prehospitalaria)} ATENCIÓN PREHOSPITALARIA`,
    pageW / 2,
    y + 4,
    { align: 'center' },
  );
  y += 12;

  // Datos generales + PX + Acompañante
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 3.5, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `Fecha: ${tiempos.fecha}`,
        `Escuadra: ${v(acta.escuadra)}`,
        `H. Salida: ${tiempos.hSalida}`,
        `H. Llegada: ${tiempos.hLlegada}`,
        `H. Entrada: ${tiempos.hEntrada}`,
        `ACTA N°: ${actaRef}`,
      ],
      [{ content: `Dirección: ${v(acta.direccion)}`, colSpan: 6 }],
      [
        { content: `Solicitante: ${v(acta.solicitante)}`, colSpan: 3 },
        { content: `Cédula N°: ${v(datos.solicitante_cedula)}`, colSpan: 2 },
        `Teléfono: ${v(acta.telefono)}`,
      ],
      [
        { content: `Nombres y Apellidos (PX): ${v(datos.paciente.nombre)}`, colSpan: 3 },
        `Sexo: ${v(datos.paciente.sexo)}`,
        `N° Cédula: ${v(datos.paciente.cedula)}`,
        `Edad: ${v(datos.paciente.edad)}`,
      ],
      [
        { content: `Nombre Acompañante: ${v(datos.acompanante.nombre)}`, colSpan: 3 },
        `Sexo: ${v(datos.acompanante.sexo)}`,
        `N° Cédula: ${v(datos.acompanante.cedula)}`,
        `Edad: ${v(datos.acompanante.edad)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // RCP
  y = seccionTitulo(doc, 'RCP', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `Inicio: ${v(datos.rcp.inicio)}`,
        `Finalizó: ${v(datos.rcp.finalizo)}`,
        `DAE: ${v(datos.rcp.dae)}`,
        `Fármaco: ${v(datos.rcp.farmaco)}`,
      ],
      [{ content: `Especifique el Fármaco: ${v(datos.rcp.especifique_farmaco)}`, colSpan: 4 }],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Vehículos (#1..#4 en M-20; #1..#3 en M-19)
  const maxVeh = esM20 ? 4 : 3;
  y = seccionTitulo(doc, `Vehículos involucrados (${maxVeh})`, y, margin, contentW);
  const vehRows: string[][] = [];
  for (let i = 0; i < maxVeh; i++) {
    const vh = datos.vehiculos[i];
    vehRows.push([
      `#${i + 1}`,
      v(vh?.conductor),
      v(vh?.cedula),
      `${v(vh?.edad)} / ${v(vh?.sexo)}`,
      v(vh?.tipo_vehiculo),
      v(vh?.marca),
      v(vh?.placa),
      v(vh?.color),
    ]);
  }
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Veh.', 'Conductor', 'N° Cédula', 'Edad/Sexo', 'Tipo', 'Marca', 'Placa', 'Color']],
    headStyles: { fillColor: LIGHT_BG, textColor: INK, fontStyle: 'bold', fontSize: 7, cellPadding: 3 },
    styles: { fontSize: 7.2, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: vehRows,
  });
  y = getLastY(doc, y) + 6;

  // Tipo de lesión + Silueta Anatómica (Frente / Espalda / Perfil) + Estado PX
  y = ensureSpace(doc, y, 165, headerOpts);
  y = seccionTitulo(doc, 'Tipo de lesión, silueta anatómica y estado del paciente', y, margin, contentW);
  const estadoLinea = esM20
    ? `${chk(datos.estado_px.encontrado_fallecido)} Encontrado Fallecido   ${chk(datos.estado_px.fallecido_atencion)} Fallecido durante la Atención   ${chk(datos.estado_px.fallecido_traslado)} Fallecido durante Traslado`
    : `${chk(datos.estado_px.consciente)} Consciente   ${chk(datos.estado_px.inconsciente)} Inconsciente   ${chk(datos.estado_px.encontrado_fallecido)} Encontrado Fallecido   ${chk(datos.estado_px.fallecido_atencion)} Fallecido Atención   ${chk(datos.estado_px.fallecido_traslado)} Fallecido Traslado`;

  const amputacionesTxt = (datos.extremidades_perdidas ?? [])
    .map((e) => EXTREMIDAD_AMPUTADA_LABELS[e])
    .filter(Boolean)
    .join(', ');
  const marcasTxt = (datos.marcas_lesion ?? [])
    .map((m) => `${TIPO_MARCA_LESION_META[m.tipo].codigo}: ${m.zona}`)
    .join(' · ');

  const boxH = 112;
  const imgBoxW = 212;
  const leftW = contentW - imgBoxW;

  // Caja izquierda: TIPO DE LESIÓN + hallazgos / amputaciones
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.45);
  doc.rect(margin, y, leftW, boxH, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...CRIMSON);
  doc.text('TIPO DE LESIÓN:', margin + 5, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...INK);
  const descLines = doc.splitTextToSize(v(datos.tipo_lesion, 'Sin descripción.'), leftW - 10).slice(0, 6);
  doc.text(descLines, margin + 5, y + 20);

  let infoY = y + 20 + Math.max(2, descLines.length) * 9.5 + 3;
  if (amputacionesTxt && infoY < y + boxH - 12) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(184, 36, 44);
    const ampLines = doc.splitTextToSize(`PÉRDIDA / AMPUTACIÓN: ${amputacionesTxt}`, leftW - 10).slice(0, 2);
    doc.text(ampLines, margin + 5, infoY);
    infoY += ampLines.length * 8.5 + 2;
  }
  if ((marcasTxt || datos.zonas_lesion.length > 0) && infoY < y + boxH - 6) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    const zTxt = marcasTxt || datos.zonas_lesion.join(', ');
    const zLines = doc.splitTextToSize(`Mapa corporal: ${zTxt}`, leftW - 10).slice(0, 3);
    doc.text(zLines, margin + 5, infoY);
  }

  // Caja derecha: Silueta anatómica (PNG exacto con marcas/amputaciones o respaldo vectorial)
  const imgX = margin + leftW;
  doc.setDrawColor(...BORDER);
  doc.rect(imgX, y, imgBoxW, boxH, 'S');
  if (datos.diagrama_lesiones_png && datos.diagrama_lesiones_png.startsWith('data:image/png;base64,')) {
    estamparFirmaPng(doc, datos.diagrama_lesiones_png, imgX + 3, y + 3, imgBoxW - 6, boxH - 6);
  } else {
    // Respaldo limpio con etiquetas Frente / Espalda / Perfil si el acta está sin marcas
    const centros = [
      { cx: imgX + 38, lbl: 'FRENTE' },
      { cx: imgX + 106, lbl: 'ESPALDA' },
      { cx: imgX + 174, lbl: 'PERFIL' },
    ];
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.7);
    for (const c of centros) {
      // Cabeza
      doc.circle(c.cx, y + 18, 5, 'S');
      // Torso
      doc.line(c.cx, y + 23, c.cx, y + 58);
      // Hombros y brazos
      doc.line(c.cx - 11, y + 29, c.cx + 11, y + 29);
      doc.line(c.cx - 11, y + 29, c.cx - 14, y + 56);
      doc.line(c.cx + 11, y + 29, c.cx + 14, y + 56);
      // Piernas
      doc.line(c.cx, y + 58, c.cx - 7, y + 92);
      doc.line(c.cx, y + 58, c.cx + 7, y + 92);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...MUTED);
      doc.text(c.lbl, c.cx, y + 104, { align: 'center' });
    }
  }

  y += boxH;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3.3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [[`ESTADO: ${estadoLinea}`]],
  });
  y = getLastY(doc, y) + 6;

  // SAMPLE + ALICIA
  y = ensureSpace(doc, y, 160, headerOpts);
  y = seccionTitulo(doc, 'SAMPLE y ALICIA', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Signos / Síntomas: ${v(datos.sample.signos_sintomas)}`, colSpan: 2 }],
      [
        `Alergia: ${v(datos.sample.alergia)} · ${v(datos.sample.alergia_especifique, '')}`.trim(),
        `Medicamento: ${v(datos.sample.medicamento)} · ${v(datos.sample.medicamento_especifique, '')}`.trim(),
      ],
      [
        `Lo último que ingirió: ${v(datos.sample.ultimo_ingirio)}`,
        `Evento relacionado al trauma: ${v(datos.sample.evento_trauma)}`,
      ],
      [
        `ALICIA · Aparición: ${v(datos.alicia.aparicion)}`,
        `Localización: ${v(datos.alicia.localizacion)}`,
      ],
      [
        `Intensidad: ${v(datos.alicia.intensidad)}`,
        `Cronología: ${v(datos.alicia.cronologia)}`,
      ],
      [
        `Incrementa: ${v(datos.alicia.incrementa)}`,
        `Alivio: ${v(datos.alicia.alivio)}`,
      ],
    ],
  });

  // ---------- CARA 2 (REVERSO) ----------
  doc.addPage();
  y = dibujarEncabezadoOficial(doc, {
    subtituloUnidad: esM20 ? 'UNIDAD M-20 · SIGNOS VITALES Y CENTRO ASISTENCIAL' : 'UNIDAD M-19 · SIGNOS VITALES Y CENTRO ASISTENCIAL',
    banderaJapon: esM20,
  });

  // Signos Vitales
  y = seccionTitulo(doc, 'Signos vitales', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 3.5, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `PULSO · Valor: ${v(datos.signos_vitales.pulso_valor)}`,
        `Frecuencia: ${v(datos.signos_vitales.pulso_frecuencia)}`,
        `Ritmo: ${v(datos.signos_vitales.pulso_ritmo)}`,
      ],
      [
        `RESPIRACIÓN · Valor: ${v(datos.signos_vitales.resp_valor)}`,
        `Frecuencia: ${v(datos.signos_vitales.resp_frecuencia)}`,
        `Ritmo: ${v(datos.signos_vitales.resp_ritmo)}`,
      ],
      [
        `TEMPERATURA · Valor: ${v(datos.signos_vitales.temp_valor)}`,
        { content: `Color: ${v(datos.signos_vitales.temp_color)}`, colSpan: 2 },
      ],
      [
        `Presión Arterial: ${v(datos.signos_vitales.presion_arterial)} mm Hg`,
        `Oxigenación: ${v(datos.signos_vitales.oxigenacion)}`,
        `Glucosa: ${v(datos.signos_vitales.glucosa)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Escala de Glasgow
  const gCalc = calcularGlasgow(datos.glasgow);
  y = seccionTitulo(doc, `Escala de Coma de Glasgow${gCalc.clasificacion ? ` · ${gCalc.clasificacion}` : ''}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        { content: 'ABERTURA OCULAR', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        `${chk(datos.glasgow.ocular === 4)} Espontánea (4)`,
        `${chk(datos.glasgow.ocular === 3)} Al estímulo Verbal (3)`,
        `${chk(datos.glasgow.ocular === 2)} Al estímulo doloroso (2)`,
        `${chk(datos.glasgow.ocular === 1)} Ninguna (1)`,
      ],
      [
        { content: 'RESPUESTA VERBAL', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        `${chk(datos.glasgow.verbal === 5)} Orientado (5)\n${chk(datos.glasgow.verbal === 4)} Confuso (4)`,
        `${chk(datos.glasgow.verbal === 3)} Palabras inadecuadas (3)`,
        `${chk(datos.glasgow.verbal === 2)} Sonido incomprensible (2)`,
        `${chk(datos.glasgow.verbal === 1)} Ninguno (1)`,
      ],
      [
        { content: 'RESPUESTA MOTORA', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        `${chk(datos.glasgow.motora === 6)} Obedece Órdenes (6)\n${chk(datos.glasgow.motora === 5)} Localiza Dolor (5)`,
        `${chk(datos.glasgow.motora === 4)} Mov. de Retirada (4)\n${chk(datos.glasgow.motora === 3)} Flexión Hipert. (3)`,
        `${chk(datos.glasgow.motora === 2)} Extensión Hipert. (2)`,
        `${chk(datos.glasgow.motora === 1)} Ninguna (1)`,
      ],
      [
        {
          content: `Clasificación: ${chk(gCalc.nivel === 'leve')} TRAUMA LEVE (13-15)    ${chk(gCalc.nivel === 'moderado')} TRAUMA MODERADO (9-12)    ${chk(gCalc.nivel === 'grave')} TRAUMA GRAVE (3-8)    ${gCalc.total !== null ? `Puntaje total: ${gCalc.total}/15` : ''}`,
          colSpan: 5,
          styles: { fontStyle: 'bold', fillColor: LIGHT_BG },
        },
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // PX identidad desconocida + Objetos entregados
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3.3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Descripción cuando el (la) PX es de identidad desconocida: ${v(datos.identidad_desconocida_desc)}`, colSpan: 3 }],
      [
        {
          content: `OBJETOS, PRENDAS O DOCUMENTOS ENTREGADOS A: ${chk(datos.objetos_entregados.destino === 'Hospital')} Hospital  ${chk(datos.objetos_entregados.destino === 'Familiar')} Familiar  ${chk(datos.objetos_entregados.destino === 'Policía')} Policía  ${chk(datos.objetos_entregados.destino === 'Otros')} Otros${datos.objetos_entregados.mencione ? ` (${datos.objetos_entregados.mencione})` : ''}`,
          colSpan: 3,
          styles: { fontStyle: 'bold', fillColor: LIGHT_BG },
        },
      ],
      [{ content: `Detalle de objetos/prendas: ${v(datos.objetos_entregados.detalle)}`, colSpan: 3 }],
      [
        `Recibe (Nombres y Apellidos): ${v(datos.objetos_entregados.nombres)}`,
        `N° Cédula: ${v(datos.objetos_entregados.cedula)}`,
        'Firma: ____________________',
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Acta de Rehúso Asistencia / Traslado
  y = seccionTitulo(doc, 'Acta de rehúso asistencia / traslado', y, margin, contentW);
  const textoRehuso = datos.rehuso.aplica
    ? `Fecha: ${v(datos.rehuso.fecha)} · Hora: ${v(datos.rehuso.hora)} · YO: ${v(datos.rehuso.nombre_paciente)}, mayor de edad identificado con N° Cédula ${v(datos.rehuso.cedula_paciente)}, he sido notificado por BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA que necesito asistencia médica. Mi negativa a aceptar asistencia médica o transporte a un hospital puede ser perjudicial para mi salud. Sin embargo, RECHAZO la asistencia médica y/o el transporte al hospital y asumo todos los riesgos y consecuencias de mi decisión; libero al BENEMÉRITO CUERPO DE BOMBEROS DE MANAGUA de cualquier responsabilidad.`
    : 'No aplica rehúso (el paciente aceptó asistencia y/o traslado).';
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 3.5, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: textoRehuso, colSpan: 3 }],
      [
        datos.firmas?.paciente_rehuso
          ? 'Firma del Paciente (capturada digitalmente):'
          : 'Firma del Paciente: ___________________',
        `Testigo: ${v(datos.rehuso.testigo)}`,
        `N° Cédula Testigo: ${v(datos.rehuso.cedula_testigo)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;
  if (datos.rehuso.aplica && datos.firmas?.paciente_rehuso) {
    y = ensureSpace(doc, y, 48, headerOpts);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(margin, y, 165, 42, 3, 3, 'S');
    estamparFirmaPng(doc, datos.firmas.paciente_rehuso, margin + 6, y + 3, 153, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text('Firma digital del paciente (Rehúso)', margin + 82.5, y + 39, { align: 'center' });
    y += 48;
  }

  // Centro Asistencial + Instituciones + Firmas
  y = ensureSpace(doc, y, 175, headerOpts);
  y = seccionTitulo(doc, 'Centro asistencial e instituciones participantes', y, margin, contentW);
  const hospCatalogo = HOSPITALES_MANAGUA.find((h) => h.codigo === datos.centro_asistencial.hospital_codigo);
  const hospVisible = hospCatalogo
    ? `${hospCatalogo.codigo} — ${hospCatalogo.nombre}${datos.centro_asistencial.hospital_nombre ? ` (${datos.centro_asistencial.hospital_nombre})` : ''}`
    : v(datos.centro_asistencial.hospital_nombre || datos.centro_asistencial.hospital_codigo);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 3.3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `Hospital: ${hospVisible}`,
        `Médico: ${v(datos.centro_asistencial.medico)}`,
        `Código MINSA: ${v(datos.centro_asistencial.codigo_minsa)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Institución', 'SI / NO', 'Medios', 'Fuerzas']],
    headStyles: { fillColor: LIGHT_BG, textColor: INK, fontStyle: 'bold', fontSize: 7.2, cellPadding: 3 },
    styles: { fontSize: 7.2, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: datos.instituciones.map((inst) => [
      inst.nombre,
      v(inst.participo),
      v(inst.medios),
      v(inst.fuerzas),
    ]),
  });
  y = getLastY(doc, y) + 10;

  // Responsable de unidad, Personal y recuadros de Firma táctil / Sello
  const tieneFirmaReceptor = Boolean(datos.firmas?.receptor_hospital);
  y = ensureSpace(doc, y, 80, headerOpts);
  const textoAncho = tieneFirmaReceptor ? contentW - 315 : contentW - 165;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...INK);
  doc.text(`RESPONSABLE DE UNIDAD: ${v(datos.responsable_unidad)}`, margin, y + 12);
  doc.setFont('helvetica', 'normal');
  const persLines = doc.splitTextToSize(`PERSONAL: ${v(datos.personal)}`, Math.max(180, textoAncho));
  doc.text(persLines, margin, y + 26);

  if (tieneFirmaReceptor) {
    const recX = pageW - margin - 308;
    doc.setDrawColor(...INK);
    doc.roundedRect(recX, y, 150, 56, 4, 4, 'S');
    estamparFirmaPng(doc, datos.firmas?.receptor_hospital, recX + 10, y + 4, 130, 34);
    doc.line(recX + 12, y + 40, recX + 138, y + 40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Firma médico / receptor', recX + 75, y + 51, { align: 'center' });
  }

  // Recuadro Firma y sello a la derecha
  const boxX = pageW - margin - 150;
  doc.setDrawColor(...INK);
  doc.roundedRect(boxX, y, 150, 56, 4, 4, 'S');
  estamparFirmaPng(doc, datos.firmas?.responsable_unidad, boxX + 10, y + 4, 130, 34);
  doc.line(boxX + 12, y + 40, boxX + 138, y + 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('Firma y sello', boxX + 75, y + 51, { align: 'center' });

  if (evidencias.length > 0) {
    y += 66;
    y = ensureSpace(doc, y, 60, headerOpts);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(`Evidencias fotográficas adjuntas (${evidencias.length}):`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(evidencias.map((e) => e.nombre_archivo).join(', '), margin, y + 11, { maxWidth: contentW });
  }
}

// =====================================================================
// FORMATO 3: ACTA OFICIAL DE INCENDIOS
// =====================================================================
function renderActaIncendios(
  doc: jsPDF,
  acta: EmergenciaRow,
  datos: ActaIncendiosDatos,
  evidencias: EvidenciaResumenPdf[],
) {
  const margin = 34;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  const tiempos = tiemposSalidaPrincipal(acta);
  const actaRef = acta.numero_acta?.trim() || `#${acta.id}`;
  const headerOpts = { tituloSeccion: 'ACTA OFICIAL DE INCENDIOS' };

  let y = dibujarEncabezadoOficial(doc, headerOpts);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text(
    `INCENDIOS:   ${chk(datos.subtipo_vivienda)} Vivienda     ${chk(datos.subtipo_bodega)} Bodega     ${chk(datos.subtipo_industria_comercio)} Industria/Comercio     ${chk(datos.subtipo_refineria)} Refinería`,
    margin,
    y + 4,
  );
  y += 12;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 3.4, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `Fecha: ${tiempos.fecha}`,
        `No. Acta: ${actaRef}`,
        `Escuadra: ${v(acta.escuadra)}`,
      ],
      [
        `Hora Salida: ${tiempos.hSalida}`,
        `Hora Llegada: ${tiempos.hLlegada}`,
        `Hora Entrada: ${tiempos.hEntrada}`,
      ],
      [{ content: `Dirección: ${v(acta.direccion)}`, colSpan: 3 }],
      [
        { content: `Solicitante: ${v(acta.solicitante)}`, colSpan: 2 },
        `Teléfono: ${v(acta.telefono)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Áreas #1, #2, #3
  datos.areas.forEach((ar, idx) => {
    const tituloArea = idx === 0 ? 'Área #1 (Afectación principal)' : `Área #${idx + 1}`;
    const hasData =
      idx === 0 ||
      Boolean(ar.nombre || ar.cedula || ar.area_total_m2 || ar.area_combustionada_m2 || ar.perdidas_materiales);
    if (!hasData && idx > 0) return;

    y = ensureSpace(doc, y, 165, headerOpts);
    y = seccionTitulo(doc, tituloArea, y, margin, contentW);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
      body: [
        [
          { content: `Nombres y Apellidos: ${v(ar.nombre)}`, colSpan: 2 },
          `Cédula: ${v(ar.cedula)}`,
        ],
        [
          `Edad: ${v(ar.edad)} · Sexo: ${v(ar.sexo)}`,
          `Área Total: ${v(ar.area_total_m2)} m²`,
          `Área Combustionada: ${v(ar.area_combustionada_m2)} m²`,
        ],
        [
          `Paredes: ${v(ar.paredes)}`,
          `Techo: ${v(ar.techo)}`,
          `Piso: ${v(ar.piso)}`,
        ],
        [{ content: `Pérdidas Materiales: ${v(ar.perdidas_materiales)}`, colSpan: 3 }],
        [
          `Pérdida Económica C$: ${v(ar.perdida_cordobas)}`,
          { content: `Pérdida Económica $: ${v(ar.perdida_dolares)}`, colSpan: 2 },
        ],
        [
          `Adultos: ${v(ar.adultos_total)} (H: ${v(ar.adultos_hombres)}, M: ${v(ar.adultos_mujeres)})`,
          {
            content: `Niños: ${v(ar.ninos_total)} (H: ${v(ar.ninos_hombres)}, M: ${v(ar.ninos_mujeres)})`,
            colSpan: 2,
          },
        ],
        ...(ar.observaciones
          ? [[{ content: `Observaciones: ${ar.observaciones}`, colSpan: 3 }]]
          : []),
      ],
    });
    y = getLastY(doc, y) + 6;
  });

  // Incendio en Vehículo
  y = ensureSpace(doc, y, 130, headerOpts);
  y = seccionTitulo(doc, `Incendio en Vehículo ${chk(datos.vehiculo.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        `Tipo: ${v(datos.vehiculo.tipo)}`,
        `Marca: ${v(datos.vehiculo.marca)}`,
        `Placa: ${v(datos.vehiculo.placa)}`,
        `Color: ${v(datos.vehiculo.color)}`,
      ],
      [{ content: `Localización: ${v(datos.vehiculo.localizacion)}`, colSpan: 4 }],
      [{ content: `Daños materiales: ${v(datos.vehiculo.danos_materiales)}`, colSpan: 4 }],
      [
        { content: `Pérdida Económica C$: ${v(datos.vehiculo.perdida_cordobas)}`, colSpan: 2 },
        { content: `Pérdida Económica $: ${v(datos.vehiculo.perdida_dolares)}`, colSpan: 2 },
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Incendio Forestal / Maleza / Vertedero / Agropecuario
  y = ensureSpace(doc, y, 110, headerOpts);
  y = seccionTitulo(doc, 'Incendio Forestal / Maleza / Vertedero / Agropecuario', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 3.2, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [
        {
          content: `${chk(datos.forestal.forestal)} Forestal     ${chk(datos.forestal.maleza)} Maleza     ${chk(datos.forestal.vertedero)} Vertedero/Basurero     ${chk(datos.forestal.agropecuario)} Agropecuario`,
          colSpan: 3,
        },
      ],
      [{ content: `Localización: ${v(datos.forestal.localizacion)}`, colSpan: 3 }],
      [
        `Área Combustionada: ${v(datos.forestal.area_m2)} m²`,
        `Manzana: ${v(datos.forestal.manzana)}`,
        `Hectárea: ${v(datos.forestal.hectarea)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Investigación + Colaboradores + Personal actuante
  y = ensureSpace(doc, y, 210, headerOpts);
  y = seccionTitulo(doc, 'Investigación (Incendios / Vehículo / Forestal / Maleza / Vertederos / Agropecuario)', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 3.5, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Origen: ${v(datos.investigacion.origen)}`],
      [`Causa: ${v(datos.investigacion.causa)}`],
    ],
  });
  y = getLastY(doc, y) + 6;

  y = seccionTitulo(doc, 'Colaboradores y personal actuante', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Colaborador', 'Detalle / Unidad', 'Medios', 'Fuerzas']],
    headStyles: { fillColor: LIGHT_BG, textColor: INK, fontStyle: 'bold', fontSize: 7.2, cellPadding: 3 },
    styles: { fontSize: 7.2, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: datos.colaboradores.map((c) => [c.nombre, v(c.detalle), v(c.medios), v(c.fuerzas)]),
  });
  y = getLastY(doc, y) + 6;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 4, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Personal Actuante (Nombres): ${v(datos.personal_actuante)}`],
      ...(evidencias.length > 0
        ? [[`Croquis / Evidencias adjuntas (${evidencias.length}): ${evidencias.map((e) => e.nombre_archivo).join(', ')}`]]
        : [['* Adjuntar croquis de la vivienda / evidencias fotográficas en expediente digital.']]),
    ],
  });
}

// =====================================================================
// FORMATO 4: ACTA OFICIAL DE OTRAS EMERGENCIAS
// =====================================================================
function renderActaOtrasEmergencias(
  doc: jsPDF,
  acta: EmergenciaRow,
  datos: ActaOtrasEmergenciasDatos,
  evidencias: EvidenciaResumenPdf[],
) {
  const margin = 34;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  const tiempos = tiemposSalidaPrincipal(acta);
  const actaRef = acta.numero_acta?.trim() || `#${acta.id}`;
  const headerOpts = { tituloSeccion: 'OTRAS EMERGENCIAS' };

  let y = dibujarEncabezadoOficial(doc, headerOpts);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 3.4, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Fecha: ${tiempos.fecha}`, `No. Acta: ${actaRef}`, `Escuadra: ${v(acta.escuadra)}`],
      [`Hora Salida: ${tiempos.hSalida}`, `Hora Llegada: ${tiempos.hLlegada}`, `Hora Entrada: ${tiempos.hEntrada}`],
      [{ content: `Dirección: ${v(acta.direccion)}`, colSpan: 3 }],
      [{ content: `Solicitante: ${v(acta.solicitante)}`, colSpan: 2 }, `Teléfono: ${v(acta.telefono)}`],
      [
        { content: `Nombres y Apellidos: ${v(datos.afectado.nombre)}`, colSpan: 3 },
      ],
      [`Cédula: ${v(datos.afectado.cedula)}`, `Edad: ${v(datos.afectado.edad)}`, `Sexo: ${v(datos.afectado.sexo)}`],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 1. Circuito
  y = seccionTitulo(doc, `Circuito ${chk(datos.circuito.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Localización: ${v(datos.circuito.localizacion)}`, colSpan: 2 }, `Voltaje: ${v(datos.circuito.voltaje)}`],
      [`No. Cable: ${v(datos.circuito.no_cable)}`, `Tipo de Línea: ${v(datos.circuito.tipo_linea)}`, `No. Transformador: ${v(datos.circuito.no_transformador)}`],
      [`Código Cuadrilla: ${v(datos.circuito.codigo_cuadrilla)}`, { content: `Notificación: ${v(datos.circuito.notificacion)}`, colSpan: 2 }],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 2. Material Peligroso - Fuga de Gas
  y = seccionTitulo(doc, `Material Peligroso - Fuga de Gas ${chk(datos.fuga_gas.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Marca Cilindro: ${v(datos.fuga_gas.marca_cilindro)}`, `No. de Serie: ${v(datos.fuga_gas.no_serie)}`, `Color: ${v(datos.fuga_gas.color)}`],
      [
        {
          content: `Capacidad:  ${chk(datos.fuga_gas.capacidad === '10 lbs.')} 10 lbs.   ${chk(datos.fuga_gas.capacidad === '25 lbs.')} 25 lbs.   ${chk(datos.fuga_gas.capacidad === '100 lbs.')} 100 lbs.`,
          colSpan: 3,
        },
      ],
      [{ content: `Localización: ${v(datos.fuga_gas.localizacion)}`, colSpan: 3 }],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 3. Material Peligroso (Otros)
  y = ensureSpace(doc, y, 165, headerOpts);
  y = seccionTitulo(doc, `Material Peligroso (Otros) ${chk(datos.matpel_otros.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Localización: ${v(datos.matpel_otros.localizacion)}`, colSpan: 2 }],
      [`Capacidad Contenedor: ${v(datos.matpel_otros.capacidad_contenedor)}`, `Riesgos: ${v(datos.matpel_otros.riesgos)}`],
      [`Tipo de Material: ${v(datos.matpel_otros.tipo_material)}`, `Forma del Contenedor: ${v(datos.matpel_otros.forma_contenedor)}`],
      [`No. ONU: ${v(datos.matpel_otros.no_onu)}`, `Nombre Sustancia: ${v(datos.matpel_otros.nombre_sustancia)}`],
      [`ZAI: ${v(datos.matpel_otros.zai)}`, `ZAP: ${v(datos.matpel_otros.zap)}`],
      [
        {
          content: `Diamante NFPA ${chk(datos.matpel_otros.diamante_aplica)} · Azul: ${v(datos.matpel_otros.diamante_azul)} · Rojo: ${v(datos.matpel_otros.diamante_rojo)} · Amarillo: ${v(datos.matpel_otros.diamante_amarillo)} · Blanco: ${v(datos.matpel_otros.diamante_blanco)}`,
          colSpan: 2,
        },
      ],
      [
        `Placa/Etiqueta ${chk(datos.matpel_otros.placa_aplica)} · Color: ${v(datos.matpel_otros.placa_color)} · Clase de Riesgo: ${v(datos.matpel_otros.placa_clase_riesgo)}`,
        `Panel Seguridad ${chk(datos.matpel_otros.panel_aplica)} · Cód. Riesgo: ${v(datos.matpel_otros.panel_codigo_riesgo)} · N° ONU: ${v(datos.matpel_otros.panel_numero_onu)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 4. Control y Exterminio de Abejas
  y = ensureSpace(doc, y, 95, headerOpts);
  y = seccionTitulo(doc, `Control y Exterminio de Abejas ${chk(datos.abejas.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Localización: ${v(datos.abejas.localizacion)}`, colSpan: 2 }],
      [
        `Adultos: ${v(datos.abejas.adultos_total)} (H: ${v(datos.abejas.adultos_hombres)}, M: ${v(datos.abejas.adultos_mujeres)})`,
        `Niños: ${v(datos.abejas.ninos_total)} (H: ${v(datos.abejas.ninos_hombres)}, M: ${v(datos.abejas.ninos_mujeres)})`,
      ],
      [{ content: `Observaciones: ${v(datos.abejas.observaciones)}`, colSpan: 2 }],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 5. Derrumbe
  y = ensureSpace(doc, y, 120, headerOpts);
  y = seccionTitulo(doc, `Derrumbe ${chk(datos.derrumbe.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [{ content: `Localización: ${v(datos.derrumbe.localizacion)}`, colSpan: 3 }],
      [
        { content: `Adultos: ${v(datos.derrumbe.adultos_total)} (H: ${v(datos.derrumbe.adultos_hombres)}, M: ${v(datos.derrumbe.adultos_mujeres)})`, colSpan: 2 },
        `Niños: ${v(datos.derrumbe.ninos_total)} (H: ${v(datos.derrumbe.ninos_hombres)}, M: ${v(datos.derrumbe.ninos_mujeres)})`,
      ],
      [
        {
          content: `Evento relacionado:  ${chk(datos.derrumbe.evento_transito)} Accidente de tránsito   ${chk(datos.derrumbe.evento_prehospitalaria)} Atención prehospitalaria   ${chk(datos.derrumbe.evento_na)} N/A`,
          colSpan: 3,
        },
      ],
      [
        `Rescate Persona: ${v(datos.derrumbe.rescate_persona)}`,
        `Animal: ${v(datos.derrumbe.rescate_animal)}`,
        `Cadáver: ${v(datos.derrumbe.rescate_cadaver)}`,
      ],
    ],
  });
  y = getLastY(doc, y) + 6;

  // 6. Animal / Reptil + 7. Recuperación de Cadáver + Otro tipo
  y = ensureSpace(doc, y, 155, headerOpts);
  y = seccionTitulo(doc, `Animal / Reptil ${chk(datos.animal_reptil.aplica)} · Recuperación de Cadáver ${chk(datos.cadaver.aplica)}`, y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Tipo de Animal/Reptil: ${v(datos.animal_reptil.tipo)}`, `Localización: ${v(datos.animal_reptil.localizacion)}`],
      [{ content: `Observaciones Animal/Reptil: ${v(datos.animal_reptil.observaciones)}`, colSpan: 2 }],
      [`Cadáver · Localización: ${v(datos.cadaver.localizacion)}`, `Posición: ${v(datos.cadaver.posicion)} · Sexo: ${v(datos.cadaver.sexo)}`],
      [`Vestimenta: ${v(datos.cadaver.vestimenta)}`, `Señas particulares: ${v(datos.cadaver.senas_particulares)}`],
      [{ content: `Mencione otro tipo de emergencia: ${v(datos.otro_tipo_emergencia)}`, colSpan: 2 }],
    ],
  });
  y = getLastY(doc, y) + 6;

  // Colaboradores + Refuerzo / Personal actuante
  y = ensureSpace(doc, y, 160, headerOpts);
  y = seccionTitulo(doc, 'Colaboradores y refuerzo (personal actuante)', y, margin, contentW);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Colaborador', 'Detalle / Unidad', 'Medios', 'Fuerzas']],
    headStyles: { fillColor: LIGHT_BG, textColor: INK, fontStyle: 'bold', fontSize: 7.2, cellPadding: 3 },
    styles: { fontSize: 7.2, cellPadding: 3, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: datos.colaboradores.map((c) => [c.nombre, v(c.detalle), v(c.medios), v(c.fuerzas)]),
  });
  y = getLastY(doc, y) + 6;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 4, textColor: INK, lineColor: BORDER, lineWidth: 0.4 },
    body: [
      [`Refuerzo / Personal Actuante (Nombres): ${v(datos.personal_actuante)}`],
      ...(evidencias.length > 0
        ? [[`Evidencias adjuntas (${evidencias.length}): ${evidencias.map((e) => e.nombre_archivo).join(', ')}`]]
        : []),
    ],
  });
}

/**
 * Genera el Acta Oficial BCBM en formato PDF A4 vertical siguiendo exactamente
 * una de las 4 plantillas oficiales: Unidad M-20, Unidad M-19, Incendios u Otras Emergencias.
 */
export function generarActaOficialPdf(
  acta: EmergenciaRow,
  evidencias: EvidenciaResumenPdf[] = [],
): Buffer {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const formato: FormatoActaOficial = sugerirFormatoActa(acta);
  const actaRef = acta.numero_acta?.trim() || `#${acta.id}`;

  if (formato === 'AMBULANCIA_M20' || formato === 'AMBULANCIA_M19') {
    const datos = crearDatosAmbulancia(formato, acta, acta.acta_datos);
    renderActaAmbulancia(doc, acta, formato, datos, evidencias);
    piePaginas(doc, actaRef, formato === 'AMBULANCIA_M20' ? 'Acta Unidad M-20' : 'Acta Unidad M-19');
  } else if (formato === 'INCENDIOS') {
    const datos = crearDatosIncendios(acta, acta.acta_datos);
    renderActaIncendios(doc, acta, datos, evidencias);
    piePaginas(doc, actaRef, 'Acta de Incendios');
  } else {
    const datos = crearDatosOtrasEmergencias(acta, acta.acta_datos);
    renderActaOtrasEmergencias(doc, acta, datos, evidencias);
    piePaginas(doc, actaRef, 'Acta de Otras Emergencias');
  }

  return Buffer.from(doc.output('arraybuffer'));
}

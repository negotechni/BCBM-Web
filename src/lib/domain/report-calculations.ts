import {
  ESTADO_EMERGENCIA_LABELS,
  nombreTipoServicio,
  normalizarBusqueda,
  PRIORIDAD_LABELS,
  RESULTADO_LABELS,
  TIPO_SERVICIO_LABELS,
} from './constants';
import { formatearPorcentaje } from './datetime';
import type {
  EstadoEmergenciaDb,
  PrioridadEmergencia,
  ReporteCabinaFila,
  ReporteConteo,
  ReporteEmergenciaActa,
  ReporteEmergenciasDatos,
  ReporteEquiposDatos,
  ReportePersonalFila,
  ResultadoEmergencia,
} from './types';

export const SIN_TIPO = 'Sin clasificar';
export const SIN_PRIORIDAD = 'Sin prioridad';
export const PENDIENTE_CIERRE = 'Pendiente de cierre';
export const SIN_RESULTADO = 'Sin resultado';

export function referenciaActa(acta: { id: number; numero: string | null }): string {
  return acta.numero && acta.numero.trim() ? acta.numero.trim() : `#${acta.id}`;
}

export function direccionVisible(direccion: string | null | undefined): string {
  return direccion && direccion.trim() ? direccion.trim() : 'Sin dirección';
}

export function esActaAbierta(estado: EstadoEmergenciaDb): boolean {
  return estado !== 'CERRADA';
}

export function resultadoVisible(acta: {
  estado: EstadoEmergenciaDb;
  resultado: ResultadoEmergencia | null;
}): string {
  if (acta.resultado) return RESULTADO_LABELS[acta.resultado];
  return esActaAbierta(acta.estado) ? PENDIENTE_CIERRE : SIN_RESULTADO;
}

export function prioridadVisible(prioridad: PrioridadEmergencia | null): string {
  return prioridad ? PRIORIDAD_LABELS[prioridad] : SIN_PRIORIDAD;
}

/**
 * Construye exactamente las mismas agregaciones, totales, porcentajes y textos resumen
 * que ReporteEmergenciasService.java.
 */
export function construirReporteEmergencias(params: {
  desde: string;
  hasta: string;
  tipoFiltro: string;
  prioridadFiltro: string;
  estadoFiltro: string;
  generado: string;
  abiertasAnteriores: number;
  actas: ReporteEmergenciaActa[];
}): ReporteEmergenciasDatos {
  const { actas, abiertasAnteriores } = params;
  const total = actas.length;
  const abiertas = actas.filter((a) => esActaAbierta(a.estado)).length;
  const cerradas = total - abiertas;

  const hacerConteo = (
    categoriasBase: string[] | null,
    selector: (a: ReporteEmergenciaActa) => string,
    ordenarPorFrecuencia: boolean,
  ): ReporteConteo[] => {
    const mapa = new Map<string, { actas: number; abiertas: number }>();
    if (categoriasBase) {
      for (const c of categoriasBase) {
        mapa.set(c, { actas: 0, abiertas: 0 });
      }
    }
    for (const a of actas) {
      const key = selector(a);
      const cur = mapa.get(key) ?? { actas: 0, abiertas: 0 };
      cur.actas += 1;
      if (esActaAbierta(a.estado)) cur.abiertas += 1;
      mapa.set(key, cur);
    }
    const lista: ReporteConteo[] = Array.from(mapa.entries()).map(([categoria, v]) => ({
      categoria,
      actas: v.actas,
      abiertas: v.abiertas,
      cerradas: v.actas - v.abiertas,
      porcentaje: total === 0 ? 0 : v.actas / total,
    }));
    if (ordenarPorFrecuencia) {
      lista.sort((a, b) => b.actas - a.actas || a.categoria.localeCompare(b.categoria, 'es'));
    }
    return lista;
  };

  const porTipo = hacerConteo(null, (a) => a.tipo || SIN_TIPO, true);
  const porPrioridad = hacerConteo(
    ['Crítica', 'Alta', 'Media', 'Baja'],
    (a) => prioridadVisible(a.prioridad),
    false,
  );
  const porEstado = hacerConteo(
    ['Pendiente', 'En proceso', 'Cerrada'],
    (a) => ESTADO_EMERGENCIA_LABELS[a.estado],
    false,
  );
  const porResultado = hacerConteo(
    ['Atendida', 'Falsa alarma', 'No atendida'],
    (a) => resultadoVisible(a),
    false,
  );

  const maxTipo = porTipo.reduce((m, c) => Math.max(m, c.actas), 0);
  const masFrecuentes = maxTipo === 0 ? [] : porTipo.filter((c) => c.actas === maxTipo);

  const resumen = `${total} ${total === 1 ? 'acta' : 'actas'} · ${abiertas} ${abiertas === 1 ? 'sigue abierta' : 'siguen abiertas'} · ${cerradas} ${cerradas === 1 ? 'cerrada' : 'cerradas'}`;

  let frecuencia = 'Sin actas para los filtros seleccionados.';
  if (masFrecuentes.length > 0) {
    const nombres = masFrecuentes.map((c) => c.categoria).join(', ');
    const primero = masFrecuentes[0];
    const etiqueta = masFrecuentes.length === 1 ? 'Tipo más frecuente' : 'Tipos más frecuentes';
    frecuencia = `${etiqueta}: ${nombres} (${primero.actas} ${primero.actas === 1 ? 'acta' : 'actas'}; ${formatearPorcentaje(primero.porcentaje)} del período)`;
  }

  const pendientesTexto = `${abiertasAnteriores} ${abiertasAnteriores === 1 ? 'acta abierta' : 'actas abiertas'} de fechas anteriores al período (mismos filtros de tipo, prioridad y estado).`;

  return {
    ...params,
    total,
    abiertas,
    cerradas,
    porTipo,
    porPrioridad,
    porEstado,
    porResultado,
    masFrecuentes,
    resumen,
    frecuencia,
    pendientesTexto,
  };
}

const SERVICIO_POR_NORMALIZADO = new Map<string, string>(
  Object.entries(TIPO_SERVICIO_LABELS).map(([k, label]) => [
    normalizarBusqueda(k.replaceAll('_', ' ')),
    label,
  ]),
);

/**
 * Corrige tildes/siglas en etiquetas "Servicio · ..." generadas por initcap() en SQL
 * y limpia el sufijo técnico "(#id)" en Personal salvo cuando existen dos personas homónimas.
 */
export function normalizarFilasCabina(filas: ReporteCabinaFila[]): ReporteCabinaFila[] {
  const nombresPersonal = new Map<string, Set<string>>();
  for (const f of filas) {
    if (f.seccion !== 'Personal') continue;
    const base = f.grupo.replace(/\s*\(#\d+\)\s*$/, '').trim();
    const set = nombresPersonal.get(base) ?? new Set<string>();
    set.add(f.grupo);
    nombresPersonal.set(base, set);
  }

  return filas.map((f) => {
    let tipo = f.tipo;
    if (tipo.startsWith('Servicio · ')) {
      const crudo = tipo.slice('Servicio · '.length).trim();
      const clave = crudo.toUpperCase().replace(/\s+/g, '_');
      const porClave = TIPO_SERVICIO_LABELS[clave];
      const porNorm = SERVICIO_POR_NORMALIZADO.get(normalizarBusqueda(crudo));
      const corregido = porClave ?? porNorm ?? nombreTipoServicio(crudo);
      tipo = `Servicio · ${corregido}`;
    }

    let grupo = f.grupo;
    if (f.seccion === 'Personal') {
      const base = grupo.replace(/\s*\(#\d+\)\s*$/, '').trim();
      const variantes = nombresPersonal.get(base);
      if (variantes && variantes.size <= 1 && base.length > 0) {
        grupo = base;
      }
    }

    return { ...f, grupo, tipo };
  });
}

/**
 * Calcula los totales y textos de resumen del Reporte de Cabina idénticos a
 * ReporteJasperService.resumen y ReportesCabinaController.
 */
export function resumenCabina(filas: ReporteCabinaFila[]) {
  let actas = 0;
  let salidasEmergencia = 0;
  let salidasOtros = 0;
  let participaciones = 0;
  const unidadesSet = new Set<string>();
  const personasSet = new Set<string>();

  for (const f of filas) {
    if (f.seccion === 'Emergencias') {
      actas += f.cantidad;
    } else if (f.seccion === 'Unidades') {
      if (f.tipo.startsWith('Emergencia · ')) salidasEmergencia += f.cantidad;
      if (f.tipo.startsWith('Servicio · ')) salidasOtros += f.cantidad;
      if (f.cantidad > 0) unidadesSet.add(f.grupo);
    } else if (f.seccion === 'Personal') {
      personasSet.add(f.grupo);
      participaciones += f.cantidad;
    }
  }

  const textoGlobal = `Resumen: ${actas} actas · ${salidasEmergencia} salidas por emergencias · ${salidasOtros} por otros servicios · ${unidadesSet.size} unidades movilizadas · ${personasSet.size} personas distintas · ${participaciones} participaciones`;

  return {
    actas,
    salidasEmergencia,
    salidasOtros,
    unidades: unidadesSet.size,
    personas: personasSet.size,
    participaciones,
    textoGlobal,
  };
}

export function resumenCabinaSeccion(
  filas: ReporteCabinaFila[],
  seccion: 'Unidades' | 'Emergencias' | 'Personal',
): string {
  const visibles = filas.filter((f) => f.seccion === seccion);
  const max = visibles.reduce((m, f) => Math.max(m, seccion === 'Emergencias' ? f.cantidad : f.total), 0);
  if (max === 0) return 'Sin actividad en este período.';
  const lideres = Array.from(
    new Set(
      visibles
        .filter((f) => (seccion === 'Emergencias' ? f.cantidad : f.total) === max)
        .map((f) => f.grupo),
    ),
  ).join(', ');

  if (seccion === 'Emergencias') {
    const pct = visibles.find((f) => f.cantidad === max)?.porcentaje ?? 0;
    return `Tipo de emergencia más frecuente · ${lideres} (${max} ${max === 1 ? 'acta' : 'actas'}; ${formatearPorcentaje(pct)} del período)`;
  }
  if (seccion === 'Personal') {
    return `Personal con más participaciones · ${lideres} (${max})`;
  }
  return `Unidad con más salidas · ${lideres} (${max})`;
}

/**
 * Construye los totales y clasificación Vencido/Programado del Reporte de Equipos y Mantenimiento.
 */
export function construirReporteEquipos(raw: {
  generado: string;
  hoy: string;
  desde: string;
  hasta: string;
  inventario: ReporteEquiposDatos['inventario'];
  dotacion: ReporteEquiposDatos['dotacion'];
  pendientes: Omit<ReporteEquiposDatos['pendientes'][number], 'situacion'>[];
  historial: ReporteEquiposDatos['historial'];
}): ReporteEquiposDatos {
  const pendientes = raw.pendientes.map((p) => ({
    ...p,
    situacion: (p.proxima < raw.hoy ? 'Vencido' : 'Programado') as 'Vencido' | 'Programado',
  }));

  const totalPiezas = raw.inventario.reduce((s, r) => s + Number(r.total), 0);
  const asignadoPiezas = raw.inventario.reduce((s, r) => s + Number(r.asignado), 0);
  const disponiblePiezas = raw.inventario.reduce((s, r) => s + Number(r.disponible), 0);
  const reparacionPiezas = raw.inventario
    .filter((r) => r.estado === 'En reparación')
    .reduce((s, r) => s + Number(r.total), 0);
  const bajaPiezas = raw.inventario
    .filter((r) => r.estado === 'De baja')
    .reduce((s, r) => s + Number(r.total), 0);
  const vencidosCount = pendientes.filter((p) => p.situacion === 'Vencido').length;

  const resumen = `${totalPiezas} piezas · ${asignadoPiezas} asignadas · ${disponiblePiezas} disponibles para asignar · ${reparacionPiezas} en reparación · ${bajaPiezas} de baja`;
  const planTexto = `${pendientes.length} revisiones pendientes · ${vencidosCount} vencidas · ${raw.historial.length} revisiones registradas en el período`;

  return {
    ...raw,
    pendientes,
    totalPiezas,
    asignadoPiezas,
    disponiblePiezas,
    reparacionPiezas,
    bajaPiezas,
    vencidosCount,
    resumen,
    planTexto,
  };
}

export function resumenPersonal(filas: ReportePersonalFila[]) {
  const participaciones = filas.reduce((s, f) => s + Number(f.participaciones), 0);
  const emergencias = filas.reduce((s, f) => s + Number(f.emergencias), 0);
  const otrosServicios = filas.reduce((s, f) => s + Number(f.otros_servicios), 0);
  return {
    personas: filas.length,
    participaciones,
    emergencias,
    otrosServicios,
    texto: `Resumen: ${filas.length} personas participantes · ${participaciones} participaciones · ${emergencias} en emergencias · ${otrosServicios} en otros servicios.`,
  };
}

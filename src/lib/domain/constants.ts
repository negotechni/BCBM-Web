import type {
  EstadoBombero,
  EstadoEmergenciaDb,
  EstadoEquipo,
  EstadoOperativoEmergencia,
  EstadoUnidad,
  GrupoCatalogo,
  PrioridadEmergencia,
  ResultadoEmergencia,
  Rol,
} from './types';

export const TIMEZONE = 'America/Managua';
export const LOCALE = 'es-NI';

export const ROL_LABELS: Record<Rol, string> = {
  ADMIN: 'Administrador',
  DESPACHADOR: 'Despachador',
  JEFE_UNIDAD: 'Jefe de unidad',
  BOMBERO: 'Bombero',
};

export function esRolCabina(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'DESPACHADOR';
}

export const ESTADO_BOMBERO_LABELS: Record<EstadoBombero, string> = {
  DISPONIBLE: 'Disponible',
  EN_EMERGENCIA: 'En emergencia',
  EN_SERVICIO: 'En servicio',
  DE_BAJA: 'De baja',
};

export const ESTADO_UNIDAD_LABELS: Record<EstadoUnidad, string> = {
  DISPONIBLE: 'Disponible',
  EN_EMERGENCIA: 'En emergencia',
  EN_SERVICIO: 'En servicio',
  MANTENIMIENTO: 'Mantenimiento',
};

export const ESTADO_EQUIPO_LABELS: Record<EstadoEquipo, string> = {
  OPERATIVO: 'Operativo',
  EN_REPARACION: 'En reparación',
  BAJA: 'De baja',
};

export const ESTADO_EMERGENCIA_LABELS: Record<EstadoEmergenciaDb, string> = {
  REPORTADA: 'Pendiente',
  EN_CURSO: 'En proceso',
  CERRADA: 'Cerrada',
};

export type GrupoEstadoOperativo = 'INCENDIO' | 'AMBULANCIA' | 'GENERAL';

export const ESTADO_OPERATIVO_META: Record<
  EstadoOperativoEmergencia,
  {
    label: string;
    shortLabel: string;
    grupo: GrupoEstadoOperativo;
    tone: 'ok' | 'danger' | 'warning' | 'info' | 'neutral';
    descripcion: string;
  }
> = {
  EN_RUTA: {
    label: 'En ruta',
    shortLabel: 'En ruta',
    grupo: 'GENERAL',
    tone: 'danger',
    descripcion: 'Unidad desplazándose hacia el lugar del incidente',
  },
  EN_ESCENA: {
    label: 'En escena',
    shortLabel: 'En escena',
    grupo: 'GENERAL',
    tone: 'warning',
    descripcion: 'Personal arribó y evalúa la situación en el sitio',
  },
  COMBATE_ACTIVO: {
    label: 'Combate activo',
    shortLabel: 'Combate activo',
    grupo: 'INCENDIO',
    tone: 'danger',
    descripcion: 'Combate directo de llamas o incidente activo',
  },
  INCENDIO_CONTROLADO: {
    label: 'Incendio controlado',
    shortLabel: 'Inc. controlado',
    grupo: 'INCENDIO',
    tone: 'ok',
    descripcion: 'Fuego contenido sin riesgo de propagación',
  },
  LIQUIDACION_ENFRIAMIENTO: {
    label: 'Liquidación / enfriamiento',
    shortLabel: 'Liquidación',
    grupo: 'INCENDIO',
    tone: 'info',
    descripcion: 'Remoción de escombros y enfriamiento de puntos calientes',
  },
  BUSQUEDA_RESCATE: {
    label: 'Búsqueda y rescate',
    shortLabel: 'Rescate',
    grupo: 'INCENDIO',
    tone: 'warning',
    descripcion: 'Labores activas de búsqueda, extracción o salvamento',
  },
  ATENDIENDO_PACIENTE: {
    label: 'Atendiendo paciente',
    shortLabel: 'Atendiendo pac.',
    grupo: 'AMBULANCIA',
    tone: 'warning',
    descripcion: 'Valoración y estabilización prehospitalaria en el lugar',
  },
  TRASLADO_HOSPITAL: {
    label: 'En traslado al hospital',
    shortLabel: 'Traslado hosp.',
    grupo: 'AMBULANCIA',
    tone: 'info',
    descripcion: 'Ambulancia trasladando paciente hacia centro asistencial',
  },
  ENTREGADO_HOSPITAL: {
    label: 'Entregado en hospital',
    shortLabel: 'Entregado hosp.',
    grupo: 'AMBULANCIA',
    tone: 'ok',
    descripcion: 'Paciente entregado al personal médico del hospital',
  },
  ATENDIDO_EN_LUGAR: {
    label: 'Atendido en el lugar',
    shortLabel: 'Atendido sitio',
    grupo: 'AMBULANCIA',
    tone: 'ok',
    descripcion: 'Paciente atendido en escena sin requerir traslado',
  },
  SOLICITA_REFUERZO: {
    label: 'Solicita refuerzo',
    shortLabel: 'Pide refuerzo',
    grupo: 'GENERAL',
    tone: 'danger',
    descripcion: 'Se solicita despacho adicional de unidad o apoyo',
  },
  SITUACION_CONTROLADA: {
    label: 'Situación controlada',
    shortLabel: 'Controlada',
    grupo: 'GENERAL',
    tone: 'ok',
    descripcion: 'Emergencia bajo control operativo',
  },
  RETORNANDO_ESTACION: {
    label: 'Retornando a estación',
    shortLabel: 'Retornando',
    grupo: 'GENERAL',
    tone: 'neutral',
    descripcion: 'Unidad en trayecto de regreso hacia base BCBM',
  },
};

export const ESTADOS_OPERATIVOS_POR_GRUPO: Record<
  GrupoEstadoOperativo,
  EstadoOperativoEmergencia[]
> = {
  INCENDIO: [
    'EN_ESCENA',
    'COMBATE_ACTIVO',
    'INCENDIO_CONTROLADO',
    'LIQUIDACION_ENFRIAMIENTO',
    'BUSQUEDA_RESCATE',
    'SOLICITA_REFUERZO',
    'RETORNANDO_ESTACION',
  ],
  AMBULANCIA: [
    'EN_ESCENA',
    'ATENDIENDO_PACIENTE',
    'TRASLADO_HOSPITAL',
    'ENTREGADO_HOSPITAL',
    'ATENDIDO_EN_LUGAR',
    'SOLICITA_REFUERZO',
    'RETORNANDO_ESTACION',
  ],
  GENERAL: [
    'EN_RUTA',
    'EN_ESCENA',
    'SITUACION_CONTROLADA',
    'SOLICITA_REFUERZO',
    'RETORNANDO_ESTACION',
  ],
};

/**
 * Sugiere qué grupo de estados por radio mostrar primero según tipo de emergencia,
 * formato de acta oficial o unidades despachadas (M-18, M-19, M-20 = ambulancias).
 */
export function detectarPerfilOperativoEmergencia(params: {
  tipoNombre?: string | null;
  actaFormato?: string | null;
  unidades?: string[];
}): GrupoEstadoOperativo {
  if (params.actaFormato === 'AMBULANCIA_M19' || params.actaFormato === 'AMBULANCIA_M20') {
    return 'AMBULANCIA';
  }
  if (params.actaFormato === 'INCENDIOS') {
    return 'INCENDIO';
  }
  const t = normalizarBusqueda(params.tipoNombre);
  if (
    t.includes('incendio') ||
    t.includes('fuego') ||
    t.includes('quema') ||
    t.includes('maleza') ||
    t.includes('estructural') ||
    t.includes('corto circuito') ||
    t.includes('fuga de gas')
  ) {
    return 'INCENDIO';
  }
  if (
    t.includes('ambulancia') ||
    t.includes('prehosp') ||
    t.includes('medic') ||
    t.includes('traslado') ||
    t.includes('paciente') ||
    t.includes('herido') ||
    t.includes('lesion') ||
    t.includes('accidente') ||
    t.includes('trauma')
  ) {
    return 'AMBULANCIA';
  }
  const cods = (params.unidades ?? []).map((u) => u.trim().toUpperCase());
  if (cods.some((c) => c === 'M-18' || c === 'M-19' || c === 'M-20')) {
    return 'AMBULANCIA';
  }
  if (cods.some((c) => ['M-41', 'M-43', 'M-44', 'M-49', 'M-50', 'M-66'].includes(c))) {
    return 'INCENDIO';
  }
  return 'GENERAL';
}

export const PRIORIDAD_LABELS: Record<PrioridadEmergencia, string> = {
  CRITICA: 'Crítica',
  ALTA: 'Alta',
  MEDIA: 'Media',
  BAJA: 'Baja',
};

export const RESULTADO_LABELS: Record<ResultadoEmergencia, string> = {
  ATENDIDA: 'Atendida',
  FALSA_ALARMA: 'Falsa alarma',
  NO_ATENDIDA: 'No atendida',
};

export const GRUPO_CATALOGO_META: Record<GrupoCatalogo, { etiqueta: string; limite: number }> = {
  RANGO: { etiqueta: 'Rangos', limite: 40 },
  COMPANIA: { etiqueta: 'Compañías', limite: 80 },
  CATEGORIA_EQUIPO: { etiqueta: 'Categorías de equipo', limite: 40 },
  TIPO_UNIDAD: { etiqueta: 'Tipos de unidad', limite: 30 },
  DEPARTAMENTO: { etiqueta: 'Escuadras y departamentos de servicio', limite: 100 },
  TIPO_SERVICIO: { etiqueta: 'Tipos de servicio', limite: 100 },
};

export const TIPO_SERVICIO_LABELS: Record<string, string> = {
  COBERTURA_EVENTOS: 'Cobertura de eventos',
  GESTION_ADMINISTRATIVA: 'Gestión administrativa',
  TALLER: 'Taller',
  CAPACITACION: 'Capacitación',
  GESTION_DPC: 'Gestión DPC',
  CAPACITACION_PERSONAL: 'Capacitación de personal',
  REUNION_OPERATIVA: 'Reunión operativa',
  GESTIONES_VARIAS: 'Gestiones varias',
  LABOR_PREVENTIVA: 'Labor preventiva',
  INFORME: 'Informe',
  PROTECCION_SERVICIOS: 'Protección de servicios',
  SERVICIO_ESPECIAL: 'Servicio especial',
  SERVICIO_FUNEBRE: 'Servicio fúnebre',
  SERVICIO_OPERATIVO: 'Servicio operativo',
  SIMULACRO: 'Simulacro',
  SUMINISTRO_COMBUSTIBLE: 'Suministro de combustible',
  SUMINISTRO_AGUA: 'Suministro de agua',
  TRASLADO_BOMBEROS: 'Traslado de bomberos',
  TRASLADO_PACIENTES: 'Traslado de pacientes',
  VIAJE_AGUA: 'Viaje de agua',
  RECORRIDO: 'Recorrido',
  OTRO: 'Otro',
};

export function nombreTipoServicio(raw: string | null | undefined): string {
  if (!raw) return '—';
  return TIPO_SERVICIO_LABELS[raw] ?? raw;
}

export function esUnidadEnSalida(estado: EstadoUnidad): boolean {
  return estado === 'EN_EMERGENCIA' || estado === 'EN_SERVICIO';
}

export function estadoMovimientoSalida(
  salida: { llegada: string | null; retorno: string | null },
  esOtroServicio: boolean,
): { texto: string; tono: 'ok' | 'danger' | 'warning' | 'neutral' } {
  if (salida.retorno) {
    return { texto: esOtroServicio ? 'Finalizado' : 'Retornó', tono: 'ok' };
  }
  if (esOtroServicio) {
    return { texto: 'En servicio', tono: 'warning' };
  }
  if (salida.llegada) {
    return { texto: 'En lugar', tono: 'warning' };
  }
  return { texto: 'En camino', tono: 'danger' };
}

export function tonoEstadoGeneral(label: string): 'ok' | 'danger' | 'warning' | 'neutral' {
  switch (label) {
    case 'Disponible':
    case 'Operativo':
    case 'Activa':
    case 'Activo':
    case 'Retornó':
    case 'Finalizado':
    case 'Programado':
      return 'ok';
    case 'En emergencia':
    case 'En servicio':
    case 'De baja':
    case 'Inactiva':
    case 'Inactivo':
    case 'En camino':
    case 'Vencido':
    case 'Crítica':
      return 'danger';
    case 'En reparación':
    case 'Mantenimiento':
    case 'Pendiente':
    case 'En lugar':
    case 'Alta':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function normalizarBusqueda(valor: string | null | undefined): string {
  if (!valor) return '';
  return valor
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

export const MESES_ES = [
  { valor: 1, nombre: 'Enero' },
  { valor: 2, nombre: 'Febrero' },
  { valor: 3, nombre: 'Marzo' },
  { valor: 4, nombre: 'Abril' },
  { valor: 5, nombre: 'Mayo' },
  { valor: 6, nombre: 'Junio' },
  { valor: 7, nombre: 'Julio' },
  { valor: 8, nombre: 'Agosto' },
  { valor: 9, nombre: 'Septiembre' },
  { valor: 10, nombre: 'Octubre' },
  { valor: 11, nombre: 'Noviembre' },
  { valor: 12, nombre: 'Diciembre' },
] as const;

export const ESTADO_ASISTENCIA_LABELS: Record<
  'PRESENTE' | 'AUSENTE' | 'PERMISO' | 'REPOSO' | 'VACACIONES' | 'FRANCO',
  string
> = {
  PRESENTE: 'Presente',
  FRANCO: 'Franco (libre)',
  PERMISO: 'Permiso',
  REPOSO: 'Reposo médico',
  VACACIONES: 'Vacaciones',
  AUSENTE: 'Ausente',
};

export const ESTADO_HIDRANTE_LABELS: Record<
  'OPERATIVO' | 'BAJA_PRESION' | 'DANADO' | 'FUERA_DE_SERVICIO',
  string
> = {
  OPERATIVO: 'Operativo',
  BAJA_PRESION: 'Baja presión',
  DANADO: 'Dañado',
  FUERA_DE_SERVICIO: 'Fuera de servicio',
};

/** Coordenadas exactas de la Estación Central del BCBM (contiguo al MTI, Managua) */
export const BCBM_ESTACION_CENTRAL = {
  nombre: 'Estación Central BCBM',
  direccion: 'Contiguo al MTI, Managua, Nicaragua',
  distrito: 'Distrito II',
  latitud: 12.150787,
  longitud: -86.283996,
} as const;

/**
 * Coincidencia multi-término insensible a acentos, mayúsculas y prefijo "#".
 * Ej: coincideTokensBusqueda('#1040 Rafael Hernández Bombero Quinta Compañía', 'rafael quinta') -> true
 */
export function coincideTokensBusqueda(haystack: string, query: string): boolean {
  const qNorm = normalizarBusqueda(query).replace(/#/g, ' ').trim();
  if (!qNorm) return true;
  const hNorm = normalizarBusqueda(haystack).replace(/#/g, ' ');
  const tokens = qNorm.split(/\s+/).filter(Boolean);
  return tokens.every((t) => hNorm.includes(t));
}

import type {
  EstadoBombero,
  EstadoEmergenciaDb,
  EstadoEquipo,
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
  BOMBERO: 'Bombero',
};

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

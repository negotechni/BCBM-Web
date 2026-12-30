export type Rol = 'ADMIN' | 'DESPACHADOR' | 'JEFE_UNIDAD' | 'BOMBERO';

export type EstadoBombero = 'DISPONIBLE' | 'EN_EMERGENCIA' | 'EN_SERVICIO' | 'DE_BAJA';
export type EstadoUnidad = 'DISPONIBLE' | 'EN_EMERGENCIA' | 'EN_SERVICIO' | 'MANTENIMIENTO';
export type EstadoEquipo = 'OPERATIVO' | 'EN_REPARACION' | 'BAJA';

/** Valores almacenados en PostgreSQL (REPORTADA = Pendiente, EN_CURSO = En proceso, CERRADA = Cerrada) */
export type EstadoEmergenciaDb = 'REPORTADA' | 'EN_CURSO' | 'CERRADA';
export type EstadoOperativoEmergencia =
  | 'EN_RUTA'
  | 'EN_ESCENA'
  | 'COMBATE_ACTIVO'
  | 'INCENDIO_CONTROLADO'
  | 'LIQUIDACION_ENFRIAMIENTO'
  | 'BUSQUEDA_RESCATE'
  | 'ATENDIENDO_PACIENTE'
  | 'TRASLADO_HOSPITAL'
  | 'ENTREGADO_HOSPITAL'
  | 'ATENDIDO_EN_LUGAR'
  | 'SOLICITA_REFUERZO'
  | 'SITUACION_CONTROLADA'
  | 'RETORNANDO_ESTACION';
export type PrioridadEmergencia = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';
export type ResultadoEmergencia = 'ATENDIDA' | 'FALSA_ALARMA' | 'NO_ATENDIDA';

export type GrupoCatalogo =
  | 'RANGO'
  | 'COMPANIA'
  | 'CATEGORIA_EQUIPO'
  | 'TIPO_UNIDAD'
  | 'DEPARTAMENTO'
  | 'TIPO_SERVICIO';

export interface SesionActiva {
  id: number;
  authUserId: string;
  username: string;
  rol: Rol;
  bomberoId: number | null;
  activo: boolean;
  email: string | null;
}

export interface BomberoRow {
  id: number;
  nombre: string;
  apellido: string;
  cedula: string | null;
  numero_carnet: string | null;
  rango: string;
  telefono: string | null;
  fecha_ingreso: string;
  estado: EstadoBombero;
  compania: string | null;
  escuadra: 'A' | 'B' | null;
  operador_todas: boolean;
  unidades_autorizadas?: number[];
}

export interface UsuarioRow {
  id: number;
  username: string;
  rol: Rol;
  bombero_id: number | null;
  activo: boolean;
  email: string | null;
  auth_user_id: string | null;
  bombero?: { id: number; nombre: string; apellido: string; estado: EstadoBombero } | null;
}

export interface TipoEmergenciaRow {
  id: number;
  version: number;
  nombre: string;
}

export interface EmergenciaRow {
  id: number;
  version: number;
  tipo_id: number | null;
  tipo_nombre: string | null;
  direccion: string | null;
  descripcion: string | null;
  prioridad: PrioridadEmergencia | null;
  estado: EstadoEmergenciaDb;
  estado_operativo?: EstadoOperativoEmergencia | null;
  estado_operativo_nota?: string | null;
  estado_operativo_actualizado_en?: string | null;
  fecha_hora: string;
  fecha_cierre: string | null;
  registrado_por: number;
  registrado_por_username: string | null;
  numero_acta: string | null;
  escuadra: string | null;
  solicitante: string | null;
  telefono: string | null;
  descripcion_final: string | null;
  resultado: ResultadoEmergencia | null;
  latitud: number | null;
  longitud: number | null;
  afectado_nombre?: string | null;
  afectado_cedula?: string | null;
  personas_atendidas?: number;
  personas_lesionadas?: number;
  personas_evacuadas?: number;
  personas_fallecidas?: number;
  hospital_codigo?: string | null;
  hospital_detalle?: string | null;
  causa_probable?: string | null;
  danos_estimados?: string | null;
  instituciones_apoyo?: string | null;
  jefe_turno_nombre?: string | null;
  acta_formato?: 'AMBULANCIA_M20' | 'AMBULANCIA_M19' | 'INCENDIOS' | 'OTRAS_EMERGENCIAS' | null;
  acta_datos?: Record<string, unknown> | null;
  salidas?: SalidaView[];
  asignaciones_legadas?: AsignacionLegadaRow[];
}

export interface AsignacionLegadaRow {
  id: number;
  unidad_codigo: string;
  bombero_nombre: string;
  bombero_apellido: string;
  fecha_asignacion: string;
}

export interface PersonaRef {
  id: number;
  nombre: string;
  numero_carnet?: string | null;
  rango?: string | null;
  compania?: string | null;
  escuadra?: 'A' | 'B' | null;
}

export interface SalidaView {
  id: number;
  emergencia_id: number | null;
  otro_servicio_id: number | null;
  unidad_id: number;
  unidad_codigo: string;
  operador: PersonaRef;
  jefe: PersonaRef | null;
  participantes: PersonaRef[];
  registrado_por: number;
  salida: string;
  llegada: string | null;
  retorno: string | null;
  escuadra_departamento: string | null;
  tipo_servicio: string | null;
  detalle: string | null;
  numero_acta: string | null;
  emergencia_estado?: EstadoEmergenciaDb | null;
  emergencia_estado_operativo?: EstadoOperativoEmergencia | null;
  emergencia_estado_operativo_nota?: string | null;
  emergencia_estado_operativo_actualizado_en?: string | null;
  emergencia_tipo_nombre?: string | null;
}

export interface UnidadRow {
  id: number;
  codigo: string;
  tipo: string;
  estado: EstadoUnidad;
}

export interface EquipoRow {
  id: number;
  nombre: string;
  categoria: string;
  cantidad: number;
  estado: EstadoEquipo;
  ultimo_mantenimiento: string | null;
  asignado: number;
  disponible: number;
  unidades_asignadas: string;
}

export interface DotacionRow {
  id: number;
  equipo_id: number;
  unidad_id: number;
  cantidad: number;
  equipo_nombre: string;
  equipo_categoria: string;
  equipo_estado: EstadoEquipo;
  unidad_codigo: string;
}

export interface MantenimientoRow {
  id: number;
  equipo_id: number;
  equipo_nombre?: string;
  fecha: string;
  descripcion: string;
  proxima_fecha: string | null;
  registrado_por: number;
  registrado_por_username: string;
}

export interface OpcionCatalogoRow {
  id: number;
  version: number;
  grupo: GrupoCatalogo;
  nombre: string;
  activo: boolean;
}

export type EstadoAsistencia = 'PRESENTE' | 'AUSENTE' | 'PERMISO' | 'REPOSO' | 'VACACIONES' | 'FRANCO';
export type EstadoHidrante = 'OPERATIVO' | 'BAJA_PRESION' | 'DANADO' | 'FUERA_DE_SERVICIO';

export interface TurnoGuardiaResumen {
  id: number;
  fecha: string;
  escuadra: 'A' | 'B';
  activo: boolean;
  iniciado_en: string;
  cerrado_en: string | null;
  observaciones: string | null;
  iniciado_por_username?: string | null;
  presentesIds: number[];
}

export interface AsistenciaRow {
  bombero_id: number;
  numero_carnet?: string | null;
  nombre: string;
  apellido: string;
  rango: string;
  compania: string | null;
  escuadra: 'A' | 'B' | null;
  estado_operativo: EstadoBombero;
  estado_asistencia: EstadoAsistencia;
  observacion: string | null;
  actualizado_en: string | null;
}

export interface HidranteRow {
  id: number;
  codigo: string;
  ubicacion: string;
  referencia: string | null;
  estado: EstadoHidrante;
  latitud: number;
  longitud: number;
  observacion: string | null;
  actualizado_en: string;
}

export interface UnidadUbicacionLive {
  unidad_id: number;
  unidad_codigo: string;
  unidad_tipo: string;
  unidad_estado: EstadoUnidad;
  activo: boolean;
  fuente?: 'PWA' | 'TRACCAR';
  latitud: number;
  longitud: number;
  velocidad_kmh: number | null;
  rumbo: number | null;
  precision_m: number | null;
  bateria_pct: number | null;
  reportado_por_username: string;
  actualizado_en: string;
}

export interface UnidadUbicacionPunto {
  id: number;
  unidad_id: number;
  salida_id: number | null;
  fuente: 'PWA' | 'TRACCAR';
  latitud: number;
  longitud: number;
  velocidad_kmh: number | null;
  rumbo: number | null;
  precision_m: number | null;
  bateria_pct: number | null;
  registrado_en: string;
}

export interface ResumenRutaGps {
  totalPuntos: number;
  distanciaKm: number;
  velocidadMaxKmh: number;
  velocidadPromKmh: number;
  duracionSegundos: number;
  inicioEn: string | null;
  finEn: string | null;
}

export interface EvidenciaRow {
  id: number;
  entidad: 'EMERGENCIA' | 'MANTENIMIENTO';
  entidad_id: number;
  nombre_archivo: string;
  mime_type: string;
  tamano_bytes: number;
  descripcion: string | null;
  subido_por: number;
  subido_por_username: string;
  subido_en: string;
  signed_url: string | null;
}

export type CategoriaNovedad =
  | 'LLAMADA_INFORMATIVA'
  | 'FALSA_LLAMADA'
  | 'PRUEBA_RADIO'
  | 'HIDRANTE'
  | 'NOVEDAD_ESTACION'
  | 'OTRO';

export type PrioridadNovedad = 'NORMAL' | 'IMPORTANTE' | 'URGENTE';

export interface LibroNovedadRow {
  id: number;
  fecha_hora: string;
  categoria: CategoriaNovedad;
  prioridad: PrioridadNovedad;
  resumen: string;
  detalle: string | null;
  escuadra: 'A' | 'B' | null;
  registrado_por_username: string;
}

export interface ChecklistItem {
  item: string;
  ok: boolean;
  nota?: string;
}

export interface RelevoTurnoRow {
  id: number;
  fecha_hora: string;
  escuadra_saliente: 'A' | 'B';
  escuadra_entrante: 'A' | 'B';
  entrega_nombre: string;
  recibe_nombre: string;
  actas_abiertas: number;
  unidades_operativas: number;
  checklist_json: ChecklistItem[];
  novedades: string | null;
  registrado_por_username: string;
}

export type TipoBitacoraUnidad =
  | 'COMBUSTIBLE'
  | 'MANTENIMIENTO'
  | 'FALLA_MECANICA'
  | 'CHECKLIST_DIARIO';

export interface BitacoraUnidadRow {
  id: number;
  unidad_id: number;
  unidad_codigo?: string;
  fecha_hora: string;
  tipo: TipoBitacoraUnidad;
  kilometraje: number | null;
  horas_bomba: number | null;
  litros_combustible: number | null;
  costo_cordobas: number | null;
  nivel_agua_pct: number | null;
  nivel_combustible_pct: number | null;
  checklist_json: ChecklistItem[] | null;
  descripcion: string;
  proximo_servicio_fecha: string | null;
  proximo_servicio_km: number | null;
  registrado_por_username: string;
}

export interface AuditLogRow {
  id: number;
  fecha_hora: string;
  tabla: string;
  accion: 'INSERT' | 'UPDATE' | 'DELETE';
  registro_id: string | null;
  actor_usuario_id: number | null;
  actor_username: string | null;
  actor_rol: string | null;
  datos_anteriores: Record<string, unknown> | null;
  datos_nuevos: Record<string, unknown> | null;
}

export interface DespachoCatalogos {
  unidades: UnidadRow[];
  personal: PersonaRef[];
  emergencias: { id: number; numero_acta: string | null; direccion: string | null; estado: EstadoEmergenciaDb }[];
  operadorTodasIds: number[];
  operadorUnidades: Record<number, number[]>;
  departamentos: string[];
  tiposServicio: string[];
  turnoActivo?: TurnoGuardiaResumen | null;
}

export interface ReporteCabinaFila {
  seccion: 'Unidades' | 'Emergencias' | 'Personal' | string;
  grupo: string;
  tipo: string;
  cantidad: number;
  total: number;
  porcentaje: number;
}

export interface ReporteEmergenciaActa {
  id: number;
  numero: string | null;
  apertura: string;
  tipo: string;
  prioridad: PrioridadEmergencia | null;
  estado: EstadoEmergenciaDb;
  direccion: string | null;
  resultado: ResultadoEmergencia | null;
  cierre: string | null;
}

export interface ReporteConteo {
  categoria: string;
  actas: number;
  abiertas: number;
  cerradas: number;
  porcentaje: number;
}

export interface ReporteEmergenciasDatos {
  desde: string;
  hasta: string;
  tipoFiltro: string;
  prioridadFiltro: string;
  estadoFiltro: string;
  generado: string;
  abiertasAnteriores: number;
  actas: ReporteEmergenciaActa[];
  total: number;
  abiertas: number;
  cerradas: number;
  porTipo: ReporteConteo[];
  porPrioridad: ReporteConteo[];
  porEstado: ReporteConteo[];
  porResultado: ReporteConteo[];
  masFrecuentes: ReporteConteo[];
  resumen: string;
  frecuencia: string;
  pendientesTexto: string;
}

export interface ReporteEquiposDatos {
  generado: string;
  hoy: string;
  desde: string;
  hasta: string;
  inventario: {
    id: number;
    equipo: string;
    categoria: string;
    estado: string;
    total: number;
    asignado: number;
    disponible: number;
  }[];
  dotacion: {
    equipo: string;
    unidad: string;
    cantidad: number;
  }[];
  pendientes: {
    equipo: string;
    fecha: string;
    proxima: string;
    descripcion: string;
    responsable: string;
    situacion: 'Vencido' | 'Programado';
  }[];
  historial: {
    equipo: string;
    fecha: string;
    proxima: string | null;
    descripcion: string;
    responsable: string;
  }[];
  totalPiezas: number;
  asignadoPiezas: number;
  disponiblePiezas: number;
  reparacionPiezas: number;
  bajaPiezas: number;
  vencidosCount: number;
  resumen: string;
  planTexto: string;
}

export interface ReportePersonalFila {
  persona: string;
  organizacion: string;
  emergencias: number;
  otros_servicios: number;
  participaciones: number;
  porcentaje: number;
}

export interface InicioResumen {
  institucional: boolean;
  username: string;
  rol: Rol;
  fechaCorte: string;
  nombrePersonal?: string;
  rangoPersonal?: string | null;
  companiaPersonal?: string | null;
  escuadraPersonal?: string | null;
  estadoPersonal?: EstadoBombero;
  emergenciasActivas?: number;
  emergenciasHoy?: number;
  unidadesTotal?: number;
  unidadesDisponibles?: number;
  personalActivo?: number;
  personalDisponible?: number;
  piezasInventario?: number;
  piezasReparacion?: number;
  emergenciasSemana?: { fecha: string; cantidad: number }[];
  estadoUnidades?: { estado: EstadoUnidad; cantidad: number }[];
  recientes?: {
    id: number;
    acta: string;
    tipo: string;
    direccion: string;
    estado: EstadoEmergenciaDb;
    prioridad: PrioridadEmergencia | null;
    fecha: string;
  }[];
  mantenimientos?: {
    id: number;
    equipo: string;
    proximaFecha: string;
    descripcion: string;
  }[];
  /** Enriquecimiento operativo en vivo para el dashboard institucional */
  turnoActivo?: {
    id: number;
    fecha: string;
    escuadra: 'A' | 'B';
    iniciado_en: string;
    presentesCount: number;
  } | null;
  salidasActivas?: (SalidaView & { esOtroServicio: boolean })[];
  flota?: {
    id: number;
    codigo: string;
    tipo: string;
    estado: EstadoUnidad;
  }[];
  novedadesRecientes?: {
    id: number;
    fecha_hora: string;
    categoria: string;
    contenido: string;
    autor_username: string;
  }[];
  otrosServiciosActivos?: number;
  hidrantesTotal?: number;
  hidrantesOperativos?: number;
}

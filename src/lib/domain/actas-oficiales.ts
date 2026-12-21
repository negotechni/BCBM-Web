import type { EmergenciaRow } from './types';

export type FormatoActaOficial =
  | 'AMBULANCIA_M20'
  | 'AMBULANCIA_M19'
  | 'INCENDIOS'
  | 'OTRAS_EMERGENCIAS';

export const FORMATO_ACTA_META: Record<
  FormatoActaOficial,
  {
    titulo: string;
    corto: string;
    subtitulo: string;
    unidadPropia?: string;
  }
> = {
  AMBULANCIA_M20: {
    titulo: 'Acta Oficial Ambulancia M-20',
    corto: 'Ambulancia M-20',
    subtitulo: 'Unidad M-20 · Colaboración del Pueblo Japonés (4 vehículos, SAMPLE, ALICIA, Glasgow, Rehúso)',
    unidadPropia: 'M-20',
  },
  AMBULANCIA_M19: {
    titulo: 'Acta Oficial Ambulancia M-19',
    corto: 'Ambulancia M-19',
    subtitulo: 'Unidad M-19 (3 vehículos, Estado PX, SAMPLE, ALICIA, Glasgow, Rehúso)',
    unidadPropia: 'M-19',
  },
  INCENDIOS: {
    titulo: 'Acta Oficial de Incendios',
    corto: 'Incendios',
    subtitulo: 'Vivienda, Bodega, Industria/Comercio, Refinería (Áreas #1–#3), Vehículo, Forestal/Maleza e Investigación',
  },
  OTRAS_EMERGENCIAS: {
    titulo: 'Acta Oficial de Otras Emergencias',
    corto: 'Otras Emergencias',
    subtitulo: 'Circuito, Fuga de Gas, Materiales Peligrosos (ONU/NFPA), Abejas, Derrumbe, Animal/Reptil y Recuperación de Cadáver',
  },
};

export interface VehiculoActa {
  conductor: string;
  cedula: string;
  edad: string;
  sexo: '' | 'M' | 'F';
  tipo_vehiculo: string;
  marca: string;
  placa: string;
  color: string;
}

export interface InstitucionApoyoActa {
  nombre: string;
  participo: '' | 'SI' | 'NO';
  detalle: string;
  medios: string;
  fuerzas: string;
}

export type TipoMarcaLesion =
  | 'HERIDA'
  | 'FRACTURA'
  | 'QUEMADURA'
  | 'TRAUMA'
  | 'DOLOR'
  | 'AMPUTACION';

export interface MarcaLesionAnatomica {
  id: string;
  vista: 'FRENTE' | 'ESPALDA' | 'PERFIL';
  x: number;
  y: number;
  tipo: TipoMarcaLesion;
  zona: string;
  nota?: string;
}

export type ExtremidadAmputada =
  | 'BRAZO_DER'
  | 'BRAZO_IZQ'
  | 'MANO_DER'
  | 'MANO_IZQ'
  | 'PIERNA_DER'
  | 'PIERNA_IZQ'
  | 'PIE_DER'
  | 'PIE_IZQ';

export const EXTREMIDAD_AMPUTADA_LABELS: Record<ExtremidadAmputada, string> = {
  BRAZO_DER: 'Brazo derecho',
  BRAZO_IZQ: 'Brazo izquierdo',
  MANO_DER: 'Mano derecha',
  MANO_IZQ: 'Mano izquierda',
  PIERNA_DER: 'Pierna derecha',
  PIERNA_IZQ: 'Pierna izquierda',
  PIE_DER: 'Pie derecho',
  PIE_IZQ: 'Pie izquierdo',
};

export const TIPO_MARCA_LESION_META: Record<
  TipoMarcaLesion,
  { codigo: string; label: string; color: string; bg: string }
> = {
  HERIDA: { codigo: 'H', label: 'Herida / Sangrado', color: '#dc2626', bg: '#fee2e2' },
  FRACTURA: { codigo: 'F', label: 'Fractura / Deform.', color: '#ea580c', bg: '#ffedd5' },
  QUEMADURA: { codigo: 'Q', label: 'Quemadura', color: '#ca8a04', bg: '#fef9c3' },
  TRAUMA: { codigo: 'T', label: 'Contusión / Trauma', color: '#2563eb', bg: '#dbeafe' },
  DOLOR: { codigo: 'D', label: 'Dolor / Inflamación', color: '#7c3aed', bg: '#f3e8ff' },
  AMPUTACION: { codigo: 'X', label: 'Amputación / Pérdida', color: '#111827', bg: '#e5e7eb' },
};

export interface TrazoLesion {
  color: string;
  puntos: [number, number][];
}

export interface ActaAmbulanciaDatos {
  correlativo: string;
  categoria_transito: boolean;
  categoria_medica: boolean;
  categoria_prehospitalaria: boolean;
  solicitante_cedula: string;
  paciente: {
    nombre: string;
    sexo: '' | 'M' | 'F';
    cedula: string;
    edad: string;
  };
  acompanante: {
    nombre: string;
    sexo: '' | 'M' | 'F';
    cedula: string;
    edad: string;
  };
  rcp: {
    inicio: string;
    finalizo: string;
    dae: '' | 'SI' | 'NO';
    farmaco: '' | 'SI' | 'NO';
    especifique_farmaco: string;
  };
  vehiculos: VehiculoActa[];
  tipo_lesion: string;
  zonas_lesion: string[];
  marcas_lesion?: MarcaLesionAnatomica[];
  extremidades_perdidas?: ExtremidadAmputada[];
  trazos_lesion?: TrazoLesion[];
  diagrama_lesiones_png?: string | null;
  estado_px: {
    consciente: boolean;
    inconsciente: boolean;
    encontrado_fallecido: boolean;
    fallecido_atencion: boolean;
    fallecido_traslado: boolean;
  };
  sample: {
    signos_sintomas: string;
    alergia: '' | 'SI' | 'NO';
    alergia_especifique: string;
    medicamento: '' | 'SI' | 'NO';
    medicamento_especifique: string;
    ultimo_ingirio: string;
    evento_trauma: string;
  };
  alicia: {
    aparicion: string;
    localizacion: string;
    intensidad: string;
    cronologia: string;
    incrementa: string;
    alivio: string;
  };
  signos_vitales: {
    pulso_valor: string;
    pulso_frecuencia: string;
    pulso_ritmo: string;
    resp_valor: string;
    resp_frecuencia: string;
    resp_ritmo: string;
    temp_valor: string;
    temp_color: string;
    presion_arterial: string;
    oxigenacion: string;
    glucosa: string;
  };
  glasgow: {
    ocular: number | null; // 4, 3, 2, 1
    verbal: number | null; // 5, 4, 3, 2, 1
    motora: number | null; // 6, 5, 4, 3, 2, 1
  };
  identidad_desconocida_desc: string;
  objetos_entregados: {
    destino: '' | 'Hospital' | 'Familiar' | 'Policía' | 'Otros';
    mencione: string;
    detalle: string;
    nombres: string;
    cedula: string;
  };
  rehuso: {
    aplica: boolean;
    fecha: string;
    hora: string;
    nombre_paciente: string;
    cedula_paciente: string;
    testigo: string;
    cedula_testigo: string;
  };
  centro_asistencial: {
    hospital_codigo: string;
    hospital_nombre: string;
    medico: string;
    codigo_minsa: string;
  };
  instituciones: InstitucionApoyoActa[];
  responsable_unidad: string;
  personal: string;
  firmas?: {
    paciente_rehuso?: string | null;
    receptor_hospital?: string | null;
    responsable_unidad?: string | null;
  };
}

export interface AreaIncendioActa {
  nombre: string;
  cedula: string;
  edad: string;
  sexo: '' | 'M' | 'F';
  area_total_m2: string;
  area_combustionada_m2: string;
  paredes: string;
  techo: string;
  piso: string;
  perdidas_materiales: string;
  perdida_cordobas: string;
  perdida_dolares: string;
  adultos_total: string;
  adultos_hombres: string;
  adultos_mujeres: string;
  ninos_total: string;
  ninos_hombres: string;
  ninos_mujeres: string;
  observaciones: string;
}

export interface ActaIncendiosDatos {
  subtipo_vivienda: boolean;
  subtipo_bodega: boolean;
  subtipo_industria_comercio: boolean;
  subtipo_refineria: boolean;
  areas: [AreaIncendioActa, AreaIncendioActa, AreaIncendioActa];
  vehiculo: {
    aplica: boolean;
    tipo: string;
    marca: string;
    placa: string;
    color: string;
    localizacion: string;
    danos_materiales: string;
    perdida_cordobas: string;
    perdida_dolares: string;
  };
  forestal: {
    forestal: boolean;
    maleza: boolean;
    vertedero: boolean;
    agropecuario: boolean;
    localizacion: string;
    area_m2: string;
    manzana: string;
    hectarea: string;
  };
  investigacion: {
    origen: string;
    causa: string;
  };
  colaboradores: InstitucionApoyoActa[];
  personal_actuante: string;
}

export interface ActaOtrasEmergenciasDatos {
  afectado: {
    nombre: string;
    cedula: string;
    edad: string;
    sexo: '' | 'M' | 'F';
  };
  circuito: {
    aplica: boolean;
    localizacion: string;
    voltaje: string;
    no_cable: string;
    tipo_linea: string;
    no_transformador: string;
    codigo_cuadrilla: string;
    notificacion: string;
  };
  fuga_gas: {
    aplica: boolean;
    marca_cilindro: string;
    no_serie: string;
    color: string;
    capacidad: '' | '10 lbs.' | '25 lbs.' | '100 lbs.';
    localizacion: string;
  };
  matpel_otros: {
    aplica: boolean;
    localizacion: string;
    capacidad_contenedor: string;
    riesgos: string;
    tipo_material: string;
    no_onu: string;
    nombre_sustancia: string;
    zai: string;
    zap: string;
    forma_contenedor: string;
    diamante_aplica: boolean;
    diamante_azul: string;
    diamante_rojo: string;
    diamante_amarillo: string;
    diamante_blanco: string;
    placa_aplica: boolean;
    placa_color: string;
    placa_clase_riesgo: string;
    panel_aplica: boolean;
    panel_codigo_riesgo: string;
    panel_numero_onu: string;
  };
  abejas: {
    aplica: boolean;
    localizacion: string;
    adultos_total: string;
    adultos_hombres: string;
    adultos_mujeres: string;
    ninos_total: string;
    ninos_hombres: string;
    ninos_mujeres: string;
    observaciones: string;
  };
  derrumbe: {
    aplica: boolean;
    localizacion: string;
    adultos_total: string;
    adultos_hombres: string;
    adultos_mujeres: string;
    ninos_total: string;
    ninos_hombres: string;
    ninos_mujeres: string;
    evento_transito: boolean;
    evento_prehospitalaria: boolean;
    evento_na: boolean;
    rescate_persona: string;
    rescate_animal: string;
    rescate_cadaver: string;
  };
  animal_reptil: {
    aplica: boolean;
    tipo: string;
    localizacion: string;
    observaciones: string;
  };
  cadaver: {
    aplica: boolean;
    localizacion: string;
    posicion: string;
    sexo: '' | 'Masculino' | 'Femenino';
    vestimenta: string;
    senas_particulares: string;
  };
  otro_tipo_emergencia: string;
  colaboradores: InstitucionApoyoActa[];
  personal_actuante: string;
}

export const ZONAS_ANATOMICAS_PX = [
  'Cabeza / Cráneo',
  'Rostro / Cuello',
  'Tórax anterior',
  'Espalda / Columna',
  'Abdomen / Pelvis',
  'Brazo izquierdo',
  'Brazo derecho',
  'Pierna izquierda',
  'Pierna derecha',
] as const;

export const INSTITUCIONES_M20 = [
  'Cruz Blanca',
  'BCBM',
  'Policía Nacional',
  'DGBN',
  'Central de Ambulancia',
] as const;

export const INSTITUCIONES_M19 = [
  'Cruz Roja',
  'Policía Nacional',
  'DGBN',
  'Unión Fenosa',
  'Alcaldía',
] as const;

export const COLABORADORES_GENERALES = [
  'Cruz Roja',
  'Policía',
  'DGBN',
  'Unión Fenosa',
  'Alcaldía',
  'Otros',
] as const;

export function sugerirFormatoActa(acta: EmergenciaRow): FormatoActaOficial {
  if (acta.acta_formato) return acta.acta_formato;

  const codigos = (acta.salidas ?? []).map((s) => s.unidad_codigo.trim().toUpperCase());
  if (codigos.includes('M-20')) return 'AMBULANCIA_M20';
  if (codigos.includes('M-19') || codigos.includes('M-18')) return 'AMBULANCIA_M19';

  const tipo = (acta.tipo_nombre ?? '').toLowerCase();
  if (tipo.includes('incendio')) return 'INCENDIOS';
  if (tipo.includes('médica') || tipo.includes('medica') || tipo.includes('tránsito') || tipo.includes('transito')) {
    return 'AMBULANCIA_M19';
  }
  return 'OTRAS_EMERGENCIAS';
}

export function calcularGlasgow(g: {
  ocular: number | null;
  verbal: number | null;
  motora: number | null;
}): { total: number | null; clasificacion: string | null; nivel: 'leve' | 'moderado' | 'grave' | null } {
  if (g.ocular === null && g.verbal === null && g.motora === null) {
    return { total: null, clasificacion: null, nivel: null };
  }
  const total = (g.ocular ?? 0) + (g.verbal ?? 0) + (g.motora ?? 0);
  if (total >= 13) return { total, clasificacion: `Trauma Leve (${total}/15)`, nivel: 'leve' };
  if (total >= 9) return { total, clasificacion: `Trauma Moderado (${total}/15)`, nivel: 'moderado' };
  return { total, clasificacion: `Trauma Grave (${total}/15)`, nivel: 'grave' };
}

function emptyVehiculo(): VehiculoActa {
  return {
    conductor: '',
    cedula: '',
    edad: '',
    sexo: '',
    tipo_vehiculo: '',
    marca: '',
    placa: '',
    color: '',
  };
}

function emptyArea(): AreaIncendioActa {
  return {
    nombre: '',
    cedula: '',
    edad: '',
    sexo: '',
    area_total_m2: '',
    area_combustionada_m2: '',
    paredes: '',
    techo: '',
    piso: '',
    perdidas_materiales: '',
    perdida_cordobas: '',
    perdida_dolares: '',
    adultos_total: '',
    adultos_hombres: '',
    adultos_mujeres: '',
    ninos_total: '',
    ninos_hombres: '',
    ninos_mujeres: '',
    observaciones: '',
  };
}

function defaultPersonalNombres(acta: EmergenciaRow): { responsable: string; personal: string } {
  const salidas = acta.salidas ?? [];
  const primera = salidas[0];
  const responsable =
    acta.jefe_turno_nombre ||
    primera?.jefe?.nombre ||
    primera?.operador?.nombre ||
    '';
  const nombres = new Set<string>();
  for (const s of salidas) {
    if (s.operador?.nombre) nombres.add(s.operador.nombre);
    if (s.jefe?.nombre) nombres.add(s.jefe.nombre);
    for (const p of s.participantes ?? []) {
      if (p.nombre) nombres.add(p.nombre);
    }
  }
  return { responsable, personal: Array.from(nombres).join(', ') };
}

export function crearDatosAmbulancia(
  formato: 'AMBULANCIA_M20' | 'AMBULANCIA_M19',
  acta: EmergenciaRow,
  raw?: Record<string, unknown> | null,
): ActaAmbulanciaDatos {
  const maxVehiculos = formato === 'AMBULANCIA_M20' ? 4 : 3;
  const instNombres = formato === 'AMBULANCIA_M20' ? INSTITUCIONES_M20 : INSTITUCIONES_M19;
  const { responsable, personal } = defaultPersonalNombres(acta);
  const src = (raw ?? {}) as Partial<ActaAmbulanciaDatos>;
  const tipoLow = (acta.tipo_nombre ?? '').toLowerCase();

  const vehiculosSrc = Array.isArray(src.vehiculos) ? src.vehiculos : [];
  const vehiculos: VehiculoActa[] = Array.from({ length: maxVehiculos }, (_, i) => ({
    ...emptyVehiculo(),
    ...(vehiculosSrc[i] ?? {}),
  }));

  const instSrc = Array.isArray(src.instituciones) ? src.instituciones : [];
  const instituciones: InstitucionApoyoActa[] = instNombres.map((nom) => {
    const found = instSrc.find((x) => x.nombre === nom);
    return {
      nombre: nom,
      participo: found?.participo ?? '',
      detalle: found?.detalle ?? '',
      medios: found?.medios ?? '',
      fuerzas: found?.fuerzas ?? '',
    };
  });

  return {
    correlativo: src.correlativo ?? '',
    categoria_transito: src.categoria_transito ?? tipoLow.includes('tránsito') ?? tipoLow.includes('transito'),
    categoria_medica: src.categoria_medica ?? (tipoLow.includes('médica') || tipoLow.includes('medica')),
    categoria_prehospitalaria: src.categoria_prehospitalaria ?? false,
    solicitante_cedula: src.solicitante_cedula ?? '',
    paciente: {
      nombre: src.paciente?.nombre ?? acta.afectado_nombre ?? '',
      sexo: src.paciente?.sexo ?? '',
      cedula: src.paciente?.cedula ?? acta.afectado_cedula ?? '',
      edad: src.paciente?.edad ?? '',
    },
    acompanante: {
      nombre: src.acompanante?.nombre ?? '',
      sexo: src.acompanante?.sexo ?? '',
      cedula: src.acompanante?.cedula ?? '',
      edad: src.acompanante?.edad ?? '',
    },
    rcp: {
      inicio: src.rcp?.inicio ?? '',
      finalizo: src.rcp?.finalizo ?? '',
      dae: src.rcp?.dae ?? '',
      farmaco: src.rcp?.farmaco ?? '',
      especifique_farmaco: src.rcp?.especifique_farmaco ?? '',
    },
    vehiculos,
    tipo_lesion: src.tipo_lesion ?? '',
    zonas_lesion: Array.isArray(src.zonas_lesion) ? src.zonas_lesion : [],
    marcas_lesion: Array.isArray(src.marcas_lesion) ? src.marcas_lesion : [],
    extremidades_perdidas: Array.isArray(src.extremidades_perdidas)
      ? src.extremidades_perdidas
      : [],
    trazos_lesion: Array.isArray(src.trazos_lesion) ? src.trazos_lesion : [],
    diagrama_lesiones_png: src.diagrama_lesiones_png ?? null,
    estado_px: {
      consciente: src.estado_px?.consciente ?? false,
      inconsciente: src.estado_px?.inconsciente ?? false,
      encontrado_fallecido: src.estado_px?.encontrado_fallecido ?? false,
      fallecido_atencion: src.estado_px?.fallecido_atencion ?? false,
      fallecido_traslado: src.estado_px?.fallecido_traslado ?? false,
    },
    sample: {
      signos_sintomas: src.sample?.signos_sintomas ?? '',
      alergia: src.sample?.alergia ?? '',
      alergia_especifique: src.sample?.alergia_especifique ?? '',
      medicamento: src.sample?.medicamento ?? '',
      medicamento_especifique: src.sample?.medicamento_especifique ?? '',
      ultimo_ingirio: src.sample?.ultimo_ingirio ?? '',
      evento_trauma: src.sample?.evento_trauma ?? acta.causa_probable ?? '',
    },
    alicia: {
      aparicion: src.alicia?.aparicion ?? '',
      localizacion: src.alicia?.localizacion ?? '',
      intensidad: src.alicia?.intensidad ?? '',
      cronologia: src.alicia?.cronologia ?? '',
      incrementa: src.alicia?.incrementa ?? '',
      alivio: src.alicia?.alivio ?? '',
    },
    signos_vitales: {
      pulso_valor: src.signos_vitales?.pulso_valor ?? '',
      pulso_frecuencia: src.signos_vitales?.pulso_frecuencia ?? '',
      pulso_ritmo: src.signos_vitales?.pulso_ritmo ?? '',
      resp_valor: src.signos_vitales?.resp_valor ?? '',
      resp_frecuencia: src.signos_vitales?.resp_frecuencia ?? '',
      resp_ritmo: src.signos_vitales?.resp_ritmo ?? '',
      temp_valor: src.signos_vitales?.temp_valor ?? '',
      temp_color: src.signos_vitales?.temp_color ?? '',
      presion_arterial: src.signos_vitales?.presion_arterial ?? '',
      oxigenacion: src.signos_vitales?.oxigenacion ?? '',
      glucosa: src.signos_vitales?.glucosa ?? '',
    },
    glasgow: {
      ocular: src.glasgow?.ocular ?? null,
      verbal: src.glasgow?.verbal ?? null,
      motora: src.glasgow?.motora ?? null,
    },
    identidad_desconocida_desc: src.identidad_desconocida_desc ?? '',
    objetos_entregados: {
      destino: src.objetos_entregados?.destino ?? '',
      mencione: src.objetos_entregados?.mencione ?? '',
      detalle: src.objetos_entregados?.detalle ?? '',
      nombres: src.objetos_entregados?.nombres ?? '',
      cedula: src.objetos_entregados?.cedula ?? '',
    },
    rehuso: {
      aplica: src.rehuso?.aplica ?? false,
      fecha: src.rehuso?.fecha ?? '',
      hora: src.rehuso?.hora ?? '',
      nombre_paciente: src.rehuso?.nombre_paciente ?? '',
      cedula_paciente: src.rehuso?.cedula_paciente ?? '',
      testigo: src.rehuso?.testigo ?? '',
      cedula_testigo: src.rehuso?.cedula_testigo ?? '',
    },
    centro_asistencial: {
      hospital_codigo: src.centro_asistencial?.hospital_codigo ?? acta.hospital_codigo ?? '',
      hospital_nombre: src.centro_asistencial?.hospital_nombre ?? acta.hospital_detalle ?? '',
      medico: src.centro_asistencial?.medico ?? '',
      codigo_minsa: src.centro_asistencial?.codigo_minsa ?? '',
    },
    instituciones,
    responsable_unidad: src.responsable_unidad ?? responsable,
    personal: src.personal ?? personal,
    firmas: {
      paciente_rehuso: src.firmas?.paciente_rehuso ?? null,
      receptor_hospital: src.firmas?.receptor_hospital ?? null,
      responsable_unidad: src.firmas?.responsable_unidad ?? null,
    },
  };
}

export function crearDatosIncendios(
  acta: EmergenciaRow,
  raw?: Record<string, unknown> | null,
): ActaIncendiosDatos {
  const { personal } = defaultPersonalNombres(acta);
  const src = (raw ?? {}) as Partial<ActaIncendiosDatos>;
  const areasSrc = Array.isArray(src.areas) ? src.areas : [];
  const a0Raw = areasSrc[0];
  const a0: AreaIncendioActa = {
    ...emptyArea(),
    ...(a0Raw ?? {}),
    nombre: a0Raw?.nombre ?? acta.afectado_nombre ?? '',
    cedula: a0Raw?.cedula ?? acta.afectado_cedula ?? '',
    perdidas_materiales: a0Raw?.perdidas_materiales ?? acta.danos_estimados ?? '',
  };
  const a1: AreaIncendioActa = { ...emptyArea(), ...(areasSrc[1] ?? {}) };
  const a2: AreaIncendioActa = { ...emptyArea(), ...(areasSrc[2] ?? {}) };

  const colSrc = Array.isArray(src.colaboradores) ? src.colaboradores : [];
  const colaboradores: InstitucionApoyoActa[] = COLABORADORES_GENERALES.map((nom) => {
    const found = colSrc.find((x) => x.nombre === nom);
    return {
      nombre: nom,
      participo: found?.participo ?? '',
      detalle: found?.detalle ?? '',
      medios: found?.medios ?? '',
      fuerzas: found?.fuerzas ?? '',
    };
  });

  return {
    subtipo_vivienda: src.subtipo_vivienda ?? false,
    subtipo_bodega: src.subtipo_bodega ?? false,
    subtipo_industria_comercio: src.subtipo_industria_comercio ?? false,
    subtipo_refineria: src.subtipo_refineria ?? false,
    areas: [a0, a1, a2],
    vehiculo: {
      aplica: src.vehiculo?.aplica ?? false,
      tipo: src.vehiculo?.tipo ?? '',
      marca: src.vehiculo?.marca ?? '',
      placa: src.vehiculo?.placa ?? '',
      color: src.vehiculo?.color ?? '',
      localizacion: src.vehiculo?.localizacion ?? '',
      danos_materiales: src.vehiculo?.danos_materiales ?? '',
      perdida_cordobas: src.vehiculo?.perdida_cordobas ?? '',
      perdida_dolares: src.vehiculo?.perdida_dolares ?? '',
    },
    forestal: {
      forestal: src.forestal?.forestal ?? false,
      maleza: src.forestal?.maleza ?? false,
      vertedero: src.forestal?.vertedero ?? false,
      agropecuario: src.forestal?.agropecuario ?? false,
      localizacion: src.forestal?.localizacion ?? '',
      area_m2: src.forestal?.area_m2 ?? '',
      manzana: src.forestal?.manzana ?? '',
      hectarea: src.forestal?.hectarea ?? '',
    },
    investigacion: {
      origen: src.investigacion?.origen ?? '',
      causa: src.investigacion?.causa ?? acta.causa_probable ?? '',
    },
    colaboradores,
    personal_actuante: src.personal_actuante ?? personal,
  };
}

export function crearDatosOtrasEmergencias(
  acta: EmergenciaRow,
  raw?: Record<string, unknown> | null,
): ActaOtrasEmergenciasDatos {
  const { personal } = defaultPersonalNombres(acta);
  const src = (raw ?? {}) as Partial<ActaOtrasEmergenciasDatos>;
  const colSrc = Array.isArray(src.colaboradores) ? src.colaboradores : [];
  const colaboradores: InstitucionApoyoActa[] = COLABORADORES_GENERALES.map((nom) => {
    const found = colSrc.find((x) => x.nombre === nom);
    return {
      nombre: nom,
      participo: found?.participo ?? '',
      detalle: found?.detalle ?? '',
      medios: found?.medios ?? '',
      fuerzas: found?.fuerzas ?? '',
    };
  });

  return {
    afectado: {
      nombre: src.afectado?.nombre ?? acta.afectado_nombre ?? '',
      cedula: src.afectado?.cedula ?? acta.afectado_cedula ?? '',
      edad: src.afectado?.edad ?? '',
      sexo: src.afectado?.sexo ?? '',
    },
    circuito: {
      aplica: src.circuito?.aplica ?? false,
      localizacion: src.circuito?.localizacion ?? '',
      voltaje: src.circuito?.voltaje ?? '',
      no_cable: src.circuito?.no_cable ?? '',
      tipo_linea: src.circuito?.tipo_linea ?? '',
      no_transformador: src.circuito?.no_transformador ?? '',
      codigo_cuadrilla: src.circuito?.codigo_cuadrilla ?? '',
      notificacion: src.circuito?.notificacion ?? '',
    },
    fuga_gas: {
      aplica: src.fuga_gas?.aplica ?? false,
      marca_cilindro: src.fuga_gas?.marca_cilindro ?? '',
      no_serie: src.fuga_gas?.no_serie ?? '',
      color: src.fuga_gas?.color ?? '',
      capacidad: src.fuga_gas?.capacidad ?? '',
      localizacion: src.fuga_gas?.localizacion ?? '',
    },
    matpel_otros: {
      aplica: src.matpel_otros?.aplica ?? false,
      localizacion: src.matpel_otros?.localizacion ?? '',
      capacidad_contenedor: src.matpel_otros?.capacidad_contenedor ?? '',
      riesgos: src.matpel_otros?.riesgos ?? '',
      tipo_material: src.matpel_otros?.tipo_material ?? '',
      no_onu: src.matpel_otros?.no_onu ?? '',
      nombre_sustancia: src.matpel_otros?.nombre_sustancia ?? '',
      zai: src.matpel_otros?.zai ?? '',
      zap: src.matpel_otros?.zap ?? '',
      forma_contenedor: src.matpel_otros?.forma_contenedor ?? '',
      diamante_aplica: src.matpel_otros?.diamante_aplica ?? false,
      diamante_azul: src.matpel_otros?.diamante_azul ?? '',
      diamante_rojo: src.matpel_otros?.diamante_rojo ?? '',
      diamante_amarillo: src.matpel_otros?.diamante_amarillo ?? '',
      diamante_blanco: src.matpel_otros?.diamante_blanco ?? '',
      placa_aplica: src.matpel_otros?.placa_aplica ?? false,
      placa_color: src.matpel_otros?.placa_color ?? '',
      placa_clase_riesgo: src.matpel_otros?.placa_clase_riesgo ?? '',
      panel_aplica: src.matpel_otros?.panel_aplica ?? false,
      panel_codigo_riesgo: src.matpel_otros?.panel_codigo_riesgo ?? '',
      panel_numero_onu: src.matpel_otros?.panel_numero_onu ?? '',
    },
    abejas: {
      aplica: src.abejas?.aplica ?? false,
      localizacion: src.abejas?.localizacion ?? '',
      adultos_total: src.abejas?.adultos_total ?? '',
      adultos_hombres: src.abejas?.adultos_hombres ?? '',
      adultos_mujeres: src.abejas?.adultos_mujeres ?? '',
      ninos_total: src.abejas?.ninos_total ?? '',
      ninos_hombres: src.abejas?.ninos_hombres ?? '',
      ninos_mujeres: src.abejas?.ninos_mujeres ?? '',
      observaciones: src.abejas?.observaciones ?? '',
    },
    derrumbe: {
      aplica: src.derrumbe?.aplica ?? false,
      localizacion: src.derrumbe?.localizacion ?? '',
      adultos_total: src.derrumbe?.adultos_total ?? '',
      adultos_hombres: src.derrumbe?.adultos_hombres ?? '',
      adultos_mujeres: src.derrumbe?.adultos_mujeres ?? '',
      ninos_total: src.derrumbe?.ninos_total ?? '',
      ninos_hombres: src.derrumbe?.ninos_hombres ?? '',
      ninos_mujeres: src.derrumbe?.ninos_mujeres ?? '',
      evento_transito: src.derrumbe?.evento_transito ?? false,
      evento_prehospitalaria: src.derrumbe?.evento_prehospitalaria ?? false,
      evento_na: src.derrumbe?.evento_na ?? false,
      rescate_persona: src.derrumbe?.rescate_persona ?? '',
      rescate_animal: src.derrumbe?.rescate_animal ?? '',
      rescate_cadaver: src.derrumbe?.rescate_cadaver ?? '',
    },
    animal_reptil: {
      aplica: src.animal_reptil?.aplica ?? false,
      tipo: src.animal_reptil?.tipo ?? '',
      localizacion: src.animal_reptil?.localizacion ?? '',
      observaciones: src.animal_reptil?.observaciones ?? '',
    },
    cadaver: {
      aplica: src.cadaver?.aplica ?? false,
      localizacion: src.cadaver?.localizacion ?? '',
      posicion: src.cadaver?.posicion ?? '',
      sexo: src.cadaver?.sexo ?? '',
      vestimenta: src.cadaver?.vestimenta ?? '',
      senas_particulares: src.cadaver?.senas_particulares ?? '',
    },
    otro_tipo_emergencia: src.otro_tipo_emergencia ?? '',
    colaboradores,
    personal_actuante: src.personal_actuante ?? personal,
  };
}

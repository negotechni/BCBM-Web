export interface HospitalManagua {
  codigo: string;
  nombre: string;
  distrito: string | null;
  nota?: string;
  latitud: number | null;
  longitud: number | null;
}

/**
 * Catálogo oficial de códigos radiales de hospitales y disposiciones prehospitalarias
 * utilizados en cabina del BCBM (H-1 a H-20).
 * Coordenadas verificadas contra OpenStreetMap (Managua, Nicaragua).
 */
export const HOSPITALES_MANAGUA: HospitalManagua[] = [
  {
    codigo: 'H-1',
    nombre: 'Hospital Vélez Paiz',
    distrito: 'Distrito III',
    nota: 'Hospital Occidental de Managua Dr. Fernando Vélez Paiz',
    latitud: 12.121444,
    longitud: -86.306188,
  },
  {
    codigo: 'H-2',
    nombre: 'Hospital Lenin Fonseca',
    distrito: 'Distrito II',
    nota: 'Hospital Escuela Antonio Lenín Fonseca',
    latitud: 12.148665,
    longitud: -86.311763,
  },
  {
    codigo: 'H-3',
    nombre: 'Hospital Manolo Morales',
    distrito: 'Distrito V',
    nota: 'Hospital Escuela Manolo Morales Peralta',
    latitud: 12.122408,
    longitud: -86.245971,
  },
  {
    codigo: 'H-4',
    nombre: 'Hospital Bautista',
    distrito: 'Distrito IV',
    latitud: 12.141601,
    longitud: -86.262551,
  },
  {
    codigo: 'H-5',
    nombre: 'Hospital Roberto Huembés',
    distrito: 'Distrito III',
    nota: 'Hospital Carlos Roberto Huembés (Policía Nacional)',
    latitud: 12.131274,
    longitud: -86.313458,
  },
  {
    codigo: 'H-6',
    nombre: 'Hospital Roberto Huembés Filial El Carmen',
    distrito: 'Distrito II',
    latitud: 12.146887,
    longitud: -86.28385,
  },
  {
    codigo: 'H-7',
    nombre: 'Hospital Bertha Calderón',
    distrito: 'Distrito III',
    nota: 'Hospital de la Mujer Bertha Calderón Roque',
    latitud: 12.124331,
    longitud: -86.298589,
  },
  {
    codigo: 'H-8',
    nombre: 'Hospital Militar',
    distrito: 'Distrito I',
    nota: 'Hospital Militar Escuela Dr. Alejandro Dávila Bolaños',
    latitud: 12.133022,
    longitud: -86.27943,
  },
  {
    codigo: 'H-9',
    nombre: 'Hospital Alemán',
    distrito: 'Distrito VI',
    nota: 'Hospital Alemán Nicaragüense',
    latitud: 12.146779,
    longitud: -86.218737,
  },
  {
    codigo: 'H-10',
    nombre: 'Clínica privada (Nombrarla)',
    distrito: null,
    nota: 'Código radial: indicar el nombre de la clínica privada en el reporte',
    latitud: null,
    longitud: null,
  },
  {
    codigo: 'H-11',
    nombre: 'Hospital La Mascota',
    distrito: 'Distrito V',
    nota: 'Hospital Infantil Manuel de Jesús Rivera "La Mascota"',
    latitud: 12.124098,
    longitud: -86.23588,
  },
  {
    codigo: 'H-12',
    nombre: 'Hospital Salud Integral Montoya',
    distrito: 'Distrito II',
    latitud: 12.148157,
    longitud: -86.289479,
  },
  {
    codigo: 'H-13',
    nombre: 'Hospital Salud Integral Filial Plaza España',
    distrito: 'Distrito I',
    latitud: 12.135466,
    longitud: -86.283982,
  },
  {
    codigo: 'H-14',
    nombre: 'Hospital Vivian Pellas',
    distrito: 'Distrito V',
    nota: 'Hospital Metropolitano Vivian Pellas',
    latitud: 12.085884,
    longitud: -86.234222,
  },
  {
    codigo: 'H-15',
    nombre: 'Atención en Ambulancia',
    distrito: null,
    nota: 'Código radial de atención brindada en ambulancia',
    latitud: null,
    longitud: null,
  },
  {
    codigo: 'H-16',
    nombre: 'Hospital Monte España',
    distrito: 'Distrito I',
    latitud: 12.114897,
    longitud: -86.265199,
  },
  {
    codigo: 'H-17',
    nombre: 'Hospital Sermesa (Mencionar Sucursal)',
    distrito: 'Distrito I',
    nota: 'Referencia marcada: Hospital Bolonia · Mencionar sucursal al reportar por radio',
    latitud: 12.139069,
    longitud: -86.282133,
  },
  {
    codigo: 'H-18',
    nombre: 'Hospital Psiquiátrico',
    distrito: 'Distrito III',
    nota: 'Hospital Psicosocial José Dolores Fletes',
    latitud: 12.138608,
    longitud: -86.308904,
  },
  {
    codigo: 'H-19',
    nombre: 'Hospital Solidaridad',
    distrito: 'Distrito IV',
    latitud: 12.14923,
    longitud: -86.250469,
  },
  {
    codigo: 'H-20',
    nombre: 'Atendido en el Lugar (No Ameritaba Traslado)',
    distrito: null,
    nota: 'Código radial: paciente atendido en escena sin traslado hospitalario',
    latitud: null,
    longitud: null,
  },
];

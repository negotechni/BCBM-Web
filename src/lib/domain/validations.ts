import { GRUPO_CATALOGO_META } from './constants';
import { ahoraManaguaIso, hoyManagua, normalizarTimestamp } from './datetime';
import type { EstadoEmergenciaDb, GrupoCatalogo } from './types';

const ACTA_REGEX = /^[\p{L}\p{N}][\p{L}\p{N}/._-]*$/u;
const TEL_REGEX = /^[+0-9 ()-]+$/;

export function validarTexto(valor: string | null | undefined, campo: string, max: number): string {
  const limpio = (valor ?? '').trim();
  if (!limpio) throw new Error(`${campo} es obligatorio.`);
  if (limpio.length > max) throw new Error(`${campo} no puede exceder ${max} caracteres.`);
  return limpio;
}

export function validarOpcional(valor: string | null | undefined, campo: string, max: number): string | null {
  const limpio = (valor ?? '').trim();
  if (!limpio) return null;
  if (limpio.length > max) throw new Error(`${campo} no puede exceder ${max} caracteres.`);
  return limpio;
}

export function validarPassword(password: string | null | undefined): string {
  if (!password) throw new Error('La contraseña es obligatoria.');
  const bytes = new TextEncoder().encode(password).length;
  if (password.length < 8 || bytes > 72) {
    throw new Error('La contraseña debe tener al menos 8 caracteres y máximo 72 bytes UTF-8.');
  }
  return password;
}

export function validarFechaPasada(fecha: string | null | undefined, campo: string): string {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error(`${campo} es obligatoria.`);
  }
  if (fecha > hoyManagua()) {
    throw new Error(`${campo} no puede ser futura.`);
  }
  return fecha;
}

export function validarNumeroActa(valor: string | null | undefined, obligatorio: boolean): string | null {
  const limpio = (valor ?? '').trim();
  if (!limpio) {
    if (obligatorio) throw new Error('El número de acta es obligatorio.');
    return null;
  }
  if (limpio.length > 30 || !ACTA_REGEX.test(limpio)) {
    throw new Error('El número de acta debe iniciar con letra o número y usar solo letras, números o / . _ - (máx. 30).');
  }
  return limpio;
}

export function validarTelefono(valor: string | null | undefined): string | null {
  const limpio = validarOpcional(valor, 'Teléfono', 30);
  if (!limpio) return null;
  if (!TEL_REGEX.test(limpio) || !/[0-9]/.test(limpio)) {
    throw new Error('El teléfono contiene caracteres inválidos o no incluye dígitos.');
  }
  return limpio;
}

export function validarCoordenadas(lat: number | null | undefined, lon: number | null | undefined): {
  latitud: number | null;
  longitud: number | null;
} {
  const hasLat = lat !== null && lat !== undefined;
  const hasLon = lon !== null && lon !== undefined;
  if (hasLat !== hasLon) {
    throw new Error('Debes indicar latitud y longitud juntas o dejar ambas vacías.');
  }
  if (lat === null || lat === undefined || lon === null || lon === undefined) {
    return { latitud: null, longitud: null };
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error('Las coordenadas están fuera del rango válido.');
  }
  return { latitud: lat, longitud: lon };
}

export function validarRangoFechas(desde: string | null | undefined, hasta: string | null | undefined, mensaje?: string): void {
  if (!desde || !hasta || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || desde > hasta) {
    throw new Error(mensaje ?? 'La fecha inicial debe ser anterior o igual a la fecha final.');
  }
}

export function validarTimestampNoFuturo(ts: string | null | undefined, campo: string): string {
  const norm = normalizarTimestamp(ts);
  if (!norm || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(norm)) {
    throw new Error(`${campo} es obligatoria.`);
  }
  // Pequeña tolerancia de 2 segundos entre navegador y servidor
  const ahora = ahoraManaguaIso();
  if (norm > ahora && Date.parse(`${norm}Z`) - Date.parse(`${ahora}Z`) > 5000) {
    throw new Error(`${campo} no puede ser futura.`);
  }
  return norm;
}

export function permiteTransicionEmergencia(actual: EstadoEmergenciaDb, destino: EstadoEmergenciaDb): boolean {
  if (actual === 'REPORTADA') return destino === 'EN_CURSO' || destino === 'CERRADA';
  if (actual === 'EN_CURSO') return destino === 'CERRADA';
  return false;
}

export function validarOrganizacionBombero(
  compania: string | null | undefined,
  escuadra: string | null | undefined,
): { compania: string | null; escuadra: 'A' | 'B' | null } {
  const cia = validarOpcional(compania, 'Compañía', 80);
  const esc = (escuadra ?? '').trim();
  if (!esc) return { compania: cia, escuadra: null };
  if (esc !== 'A' && esc !== 'B') throw new Error('La escuadra debe ser A o B.');
  if (!cia) throw new Error('Indica la compañía de esta escuadra.');
  return { compania: cia, escuadra: esc };
}

export function validarOpcionCatalogo(grupo: GrupoCatalogo, nombre: string): string {
  const meta = GRUPO_CATALOGO_META[grupo];
  if (!meta) throw new Error('Grupo de catálogo inválido.');
  return validarTexto(nombre, 'Nombre', meta.limite);
}

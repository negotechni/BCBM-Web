import { LOCALE, TIMEZONE } from './constants';

/**
 * Utilidades de fecha y hora coherentes con America/Managua (UTC-6 sin DST).
 * PostgreSQL almacena TIMESTAMP sin zona horaria representando hora oficial de Managua.
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Devuelve la fecha actual en America/Managua en formato YYYY-MM-DD */
export function hoyManagua(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/** Devuelve la fecha y hora actual en America/Managua en formato YYYY-MM-DDTHH:mm:ss */
export function ahoraManaguaIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const h = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${h}:${get('minute')}:${get('second')}`;
}

/** Primer día del mes actual en America/Managua (YYYY-MM-01) */
export function primerDiaMesManagua(): string {
  const hoy = hoyManagua();
  return `${hoy.slice(0, 7)}-01`;
}

/** Suma días a una fecha YYYY-MM-DD sin problemas de zona horaria */
export function sumarDias(isoDate: string, dias: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Mes y año actuales en America/Managua */
export function mesAnioActualManagua(): { mes: number; anio: number } {
  const hoy = hoyManagua();
  return {
    anio: Number(hoy.slice(0, 4)),
    mes: Number(hoy.slice(5, 7)),
  };
}

/** Rango semiabierto [inicio, finExclusivo) para un mes/año */
export function rangoMesTimestamp(anio: number, mes: number): { desde: string; hasta: string } {
  const desde = `${anio}-${pad2(mes)}-01T00:00:00`;
  const nextAnio = mes === 12 ? anio + 1 : anio;
  const nextMes = mes === 12 ? 1 : mes + 1;
  const hasta = `${nextAnio}-${pad2(nextMes)}-01T00:00:00`;
  return { desde, hasta };
}

/** Normaliza timestamp de PostgreSQL ("2026-12-16 14:05:00" o ISO) a "YYYY-MM-DDTHH:mm:ss" */
export function normalizarTimestamp(raw: string | null | undefined): string {
  if (!raw) return '';
  const clean = raw.trim().replace(' ', 'T').replace(/Z$/, '').split('.')[0];
  if (clean.length === 16) return `${clean}:00`;
  return clean;
}

/** Formatea YYYY-MM-DD a dd/MM/yyyy */
export function formatearFecha(isoDate: string | null | undefined, vacio = 'Sin registro'): string {
  if (!isoDate) return vacio;
  const dPart = isoDate.slice(0, 10);
  const parts = dPart.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Formatea timestamp a dd/MM/yyyy HH:mm:ss */
export function formatearFechaHora(
  raw: string | null | undefined,
  vacio = 'Pendiente',
  conSegundos = true,
): string {
  if (!raw) return vacio;
  const norm = normalizarTimestamp(raw);
  const [datePart, timePart = '00:00:00'] = norm.split('T');
  const d = formatearFecha(datePart, vacio);
  const t = conSegundos ? timePart.slice(0, 8) : timePart.slice(0, 5);
  return `${d} ${t}`;
}

/** Fecha larga institucional en español de Nicaragua */
export function fechaLargaManagua(): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

/** Fecha larga con día de semana */
export function fechaCompletaManagua(): string {
  const txt = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

/** Formatea día corto para gráfico semanal ("lun 14") */
export function diaCorto(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIMEZONE,
    weekday: 'short',
    day: 'numeric',
  }).format(dt);
}

/** Convierte porcentaje 0..1 a "50.0%" con formato es-NI */
export function formatearPorcentaje(valor: number): string {
  const pct = Number.isFinite(valor) ? valor * 100 : 0;
  return `${pct.toFixed(1)}%`;
}

/** Convierte "YYYY-MM-DDTHH:mm:ss" a Date UTC-neutral para celdas Excel */
export function timestampParaExcel(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const norm = normalizarTimestamp(raw);
  const [dPart, tPart = '00:00:00'] = norm.split('T');
  const [y, m, d] = dPart.split('-').map(Number);
  const [hh, mm, ss] = tPart.split(':').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d, hh || 0, mm || 0, ss || 0));
}

export function fechaParaExcel(isoDate: string | null | undefined): Date | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
}

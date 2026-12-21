import { NextResponse } from 'next/server';
import { ahoraManaguaIso, hoyManagua } from '@/lib/domain/datetime';
import { calcularResumenRuta } from '@/lib/domain/gps-ruta';
import type { UnidadUbicacionPunto } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

function restarHorasManagua(isoManagua: string, horas: number): string {
  const m = isoManagua.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return isoManagua;
  const ms =
    Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6]),
    ) -
    horas * 3600 * 1000;
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);

    const fecha = (searchParams.get('fecha') || hoyManagua()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      throw new HttpError(400, 'Formato de fecha inválido (esperado YYYY-MM-DD).');
    }

    const rango = (searchParams.get('rango') || 'dia').trim(); // dia | 1h | 4h | 12h
    const unidadIdParam = searchParams.get('unidadId');
    const salidaIdParam = searchParams.get('salidaId');

    const ahoraIso = ahoraManaguaIso();
    let desde = `${fecha}T00:00:00`;
    let hasta = `${fecha}T23:59:59`;

    if (rango === '1h' || rango === '4h' || rango === '12h') {
      const hrs = rango === '1h' ? 1 : rango === '4h' ? 4 : 12;
      desde = restarHorasManagua(ahoraIso, hrs);
      hasta = ahoraIso;
    }

    const [{ data: unidades, error: uErr }, { data: activosFechaRows, error: aErr }] =
      await Promise.all([
        supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
        supabase
          .from('unidad_ubicacion_historial')
          .select('unidad_id')
          .gte('registrado_en', desde)
          .lte('registrado_en', hasta)
          .limit(2000),
      ]);

    if (uErr) throw uErr;
    if (aErr) throw aErr;

    const unidadesConPuntosIds = Array.from(
      new Set((activosFechaRows ?? []).map((r) => Number(r.unidad_id))),
    );

    const unidadId = unidadIdParam ? Number(unidadIdParam) : null;
    const salidaId = salidaIdParam ? Number(salidaIdParam) : null;

    if (!unidadId && !salidaId) {
      return NextResponse.json({
        unidades: unidades ?? [],
        unidadesConPuntosIds,
        puntos: [],
        resumen: calcularResumenRuta([]),
      });
    }

    let q = supabase
      .from('unidad_ubicacion_historial')
      .select(
        'id, unidad_id, salida_id, fuente, latitud, longitud, velocidad_kmh, rumbo, precision_m, bateria_pct, registrado_en',
      )
      .order('registrado_en', { ascending: true })
      .order('id', { ascending: true })
      .limit(2000);

    if (salidaId && Number.isInteger(salidaId) && salidaId > 0) {
      q = q.eq('salida_id', salidaId);
    } else if (unidadId && Number.isInteger(unidadId) && unidadId > 0) {
      q = q.eq('unidad_id', unidadId).gte('registrado_en', desde).lte('registrado_en', hasta);
    } else {
      throw new HttpError(400, 'Parámetro de unidad o salida inválido.');
    }

    const { data: rows, error: pErr } = await q;
    if (pErr) throw pErr;

    const puntos: UnidadUbicacionPunto[] = (rows ?? []).map((r) => ({
      id: Number(r.id),
      unidad_id: Number(r.unidad_id),
      salida_id: r.salida_id !== null ? Number(r.salida_id) : null,
      fuente: r.fuente === 'TRACCAR' ? 'TRACCAR' : 'PWA',
      latitud: Number(r.latitud),
      longitud: Number(r.longitud),
      velocidad_kmh: r.velocidad_kmh !== null ? Number(r.velocidad_kmh) : null,
      rumbo: r.rumbo !== null ? Number(r.rumbo) : null,
      precision_m: r.precision_m !== null ? Number(r.precision_m) : null,
      bateria_pct: r.bateria_pct !== null ? Number(r.bateria_pct) : null,
      registrado_en: String(r.registrado_en),
    }));

    return NextResponse.json({
      unidades: unidades ?? [],
      unidadesConPuntosIds,
      puntos,
      resumen: calcularResumenRuta(puntos),
    });
  } catch (error) {
    return jsonError(error);
  }
}

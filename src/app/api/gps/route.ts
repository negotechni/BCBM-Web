import { NextResponse } from 'next/server';
import type { EstadoUnidad, UnidadUbicacionLive } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase, sesion } = await exigirSesion();

    const [{ data: unidades, error: uErr }, { data: ubRows, error: gErr }, { data: salidasActivas }] =
      await Promise.all([
        supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
        supabase
          .from('unidad_ubicacion')
          .select(
            'unidad_id, activo, fuente, latitud, longitud, velocidad_kmh, rumbo, precision_m, bateria_pct, actualizado_en, unidad:unidad_id(codigo, tipo, estado), usuario:reportado_por(username)',
          )
          .eq('activo', true)
          .order('actualizado_en', { ascending: false }),
        supabase
          .from('salida_unidad')
          .select('id, unidad_id, operador_id, jefe_id, salida')
          .is('retorno', null),
      ]);

    if (uErr) throw uErr;
    if (gErr) throw gErr;

    const ubicaciones: UnidadUbicacionLive[] = (ubRows ?? []).map((r) => {
      const u = Array.isArray(r.unidad) ? r.unidad[0] : r.unidad;
      const usr = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
      return {
        unidad_id: r.unidad_id as number,
        unidad_codigo: (u?.codigo as string) ?? `#${r.unidad_id}`,
        unidad_tipo: (u?.tipo as string) ?? '',
        unidad_estado: (u?.estado as EstadoUnidad) ?? 'DISPONIBLE',
        activo: Boolean(r.activo),
        fuente: (r.fuente === 'TRACCAR' ? 'TRACCAR' : 'PWA') as 'PWA' | 'TRACCAR',
        latitud: Number(r.latitud),
        longitud: Number(r.longitud),
        velocidad_kmh: r.velocidad_kmh !== null ? Number(r.velocidad_kmh) : null,
        rumbo: r.rumbo !== null ? Number(r.rumbo) : null,
        precision_m: r.precision_m !== null ? Number(r.precision_m) : null,
        bateria_pct: r.bateria_pct !== null ? Number(r.bateria_pct) : null,
        reportado_por_username: (usr?.username as string) ?? (r.fuente === 'TRACCAR' ? 'Traccar Client' : 'cabina'),
        actualizado_en: r.actualizado_en as string,
      };
    });

    // Sugerir unidad si el usuario actual es operador o jefe de una salida activa
    let unidadSugeridaId: number | null = null;
    if (sesion.bomberoId && salidasActivas) {
      const propia = salidasActivas.find(
        (s) => s.operador_id === sesion.bomberoId || s.jefe_id === sesion.bomberoId,
      );
      if (propia) unidadSugeridaId = propia.unidad_id as number;
    }

    return NextResponse.json({
      unidades: unidades ?? [],
      ubicaciones,
      unidadSugeridaId,
      salidasActivasUnidadIds: (salidasActivas ?? []).map((s) => s.unidad_id as number),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion();
    const body = (await request.json()) as {
      unidad_id?: number;
      latitud?: number;
      longitud?: number;
      velocidad_kmh?: number | null;
      rumbo?: number | null;
      precision_m?: number | null;
      bateria_pct?: number | null;
    };

    const unidadId = Number(body.unidad_id);
    const lat = Number(body.latitud);
    const lon = Number(body.longitud);

    if (!Number.isInteger(unidadId) || unidadId <= 0) {
      throw new HttpError(400, 'Selecciona una unidad válida para transmitir GPS.');
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      throw new HttpError(400, 'Coordenadas GPS inválidas.');
    }

    const vel =
      body.velocidad_kmh !== null && body.velocidad_kmh !== undefined && Number.isFinite(Number(body.velocidad_kmh))
        ? Math.max(0, Number(body.velocidad_kmh))
        : null;
    const rumbo =
      body.rumbo !== null && body.rumbo !== undefined && Number.isFinite(Number(body.rumbo))
        ? Number(body.rumbo)
        : null;
    const prec =
      body.precision_m !== null && body.precision_m !== undefined && Number.isFinite(Number(body.precision_m))
        ? Math.max(0, Number(body.precision_m))
        : null;
    const bat =
      body.bateria_pct !== null && body.bateria_pct !== undefined && Number.isFinite(Number(body.bateria_pct))
        ? Math.min(100, Math.max(0, Math.round(Number(body.bateria_pct))))
        : null;

    const { error } = await supabase.rpc('rpc_gps_reportar_ubicacion', {
      p_unidad_id: unidadId,
      p_latitud: lat,
      p_longitud: lon,
      p_velocidad_kmh: vel,
      p_rumbo: rumbo,
      p_precision_m: prec,
      p_bateria_pct: bat,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase } = await exigirSesion();
    const { searchParams } = new URL(request.url);
    const unidadId = Number(searchParams.get('unidadId') || '0');
    if (!Number.isInteger(unidadId) || unidadId <= 0) {
      throw new HttpError(400, 'ID de unidad inválido.');
    }

    const { error } = await supabase.rpc('rpc_gps_detener_ubicacion', {
      p_unidad_id: unidadId,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, mensaje: 'Transmisión GPS detenida.' });
  } catch (error) {
    return jsonError(error);
  }
}

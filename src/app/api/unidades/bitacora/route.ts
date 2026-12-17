import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { sesion, supabase } = await exigirSesion();
    const { searchParams } = new URL(request.url);
    const unidadId = searchParams.get('unidadId') ? Number(searchParams.get('unidadId')) : null;

    let query = supabase
      .from('bitacora_unidad')
      .select(
        `id, unidad_id, fecha_hora, tipo, kilometraje, horas_bomba, litros_combustible,
         costo_cordobas, nivel_agua_pct, nivel_combustible_pct, checklist_json, descripcion,
         proximo_servicio_fecha, proximo_servicio_km,
         unidad:unidad_id(codigo),
         usuario:registrado_por(username)`,
      )
      .order('fecha_hora', { ascending: false })
      .order('id', { ascending: false })
      .limit(80);

    if (unidadId && Number.isInteger(unidadId) && unidadId > 0) {
      query = query.eq('unidad_id', unidadId);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const registros = (rows ?? []).map((r) => {
      const u = Array.isArray(r.unidad) ? r.unidad[0] : r.unidad;
      const usr = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
      return {
        id: r.id,
        unidad_id: r.unidad_id,
        unidad_codigo: u?.codigo ?? `#${r.unidad_id}`,
        fecha_hora: r.fecha_hora,
        tipo: r.tipo,
        kilometraje: r.kilometraje !== null ? Number(r.kilometraje) : null,
        horas_bomba: r.horas_bomba !== null ? Number(r.horas_bomba) : null,
        litros_combustible: r.litros_combustible !== null ? Number(r.litros_combustible) : null,
        costo_cordobas: r.costo_cordobas !== null ? Number(r.costo_cordobas) : null,
        nivel_agua_pct: r.nivel_agua_pct,
        nivel_combustible_pct: r.nivel_combustible_pct,
        checklist_json: Array.isArray(r.checklist_json) ? r.checklist_json : null,
        descripcion: r.descripcion,
        proximo_servicio_fecha: r.proximo_servicio_fecha,
        proximo_servicio_km: r.proximo_servicio_km !== null ? Number(r.proximo_servicio_km) : null,
        registrado_por_username: usr?.username ?? '—',
      };
    });

    return NextResponse.json({ rol: sesion.rol, registros });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      unidad_id?: number;
      tipo?: string;
      kilometraje?: number | null;
      horas_bomba?: number | null;
      litros_combustible?: number | null;
      costo_cordobas?: number | null;
      nivel_agua_pct?: number | null;
      nivel_combustible_pct?: number | null;
      checklist_json?: { item: string; ok: boolean; nota?: string }[] | null;
      descripcion?: string;
      proximo_servicio_fecha?: string | null;
      proximo_servicio_km?: number | null;
    };

    const numOrNull = (v: unknown) =>
      v === '' || v === null || v === undefined ? null : Number(v);

    const { data, error } = await supabase.rpc('rpc_registrar_bitacora_unidad', {
      p_unidad_id: Number(body.unidad_id),
      p_tipo: body.tipo ?? 'CHECKLIST_DIARIO',
      p_kilometraje: numOrNull(body.kilometraje),
      p_horas_bomba: numOrNull(body.horas_bomba),
      p_litros_combustible: numOrNull(body.litros_combustible),
      p_costo_cordobas: numOrNull(body.costo_cordobas),
      p_nivel_agua_pct: numOrNull(body.nivel_agua_pct),
      p_nivel_combustible_pct: numOrNull(body.nivel_combustible_pct),
      p_checklist_json: body.checklist_json ?? null,
      p_descripcion: body.descripcion ?? '',
      p_proximo_servicio_fecha: body.proximo_servicio_fecha || null,
      p_proximo_servicio_km: numOrNull(body.proximo_servicio_km),
    });
    if (error) throw error;

    return NextResponse.json({
      id: data,
      mensaje: 'Registro guardado en la bitácora de la unidad.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

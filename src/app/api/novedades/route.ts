import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const categoria = (searchParams.get('categoria') || '').trim().toUpperCase();

    let novQuery = supabase
      .from('libro_novedad')
      .select(
        'id, fecha_hora, categoria, prioridad, resumen, detalle, escuadra, usuario:registrado_por(username)',
      )
      .order('fecha_hora', { ascending: false })
      .order('id', { ascending: false })
      .limit(100);

    if (categoria) {
      novQuery = novQuery.eq('categoria', categoria);
    }

    const [
      { data: novRows, error: nErr },
      { data: relRows, error: rErr },
      { count: actasAbiertas },
      { count: unidadesDisp },
      { data: turnoActivo },
    ] = await Promise.all([
      novQuery,
      supabase
        .from('relevo_turno')
        .select(
          'id, fecha_hora, escuadra_saliente, escuadra_entrante, entrega_nombre, recibe_nombre, actas_abiertas, unidades_operativas, checklist_json, novedades, usuario:registrado_por(username)',
        )
        .order('fecha_hora', { ascending: false })
        .order('id', { ascending: false })
        .limit(40),
      supabase.from('emergencia').select('id', { count: 'exact', head: true }).neq('estado', 'CERRADA'),
      supabase.from('unidad').select('id', { count: 'exact', head: true }).eq('estado', 'DISPONIBLE'),
      supabase
        .from('turno_guardia')
        .select('id, escuadra, fecha')
        .eq('activo', true)
        .maybeSingle(),
    ]);

    if (nErr) throw nErr;
    if (rErr) throw rErr;

    const novedades = (novRows ?? []).map((n) => {
      const u = Array.isArray(n.usuario) ? n.usuario[0] : n.usuario;
      return {
        id: n.id,
        fecha_hora: n.fecha_hora,
        categoria: n.categoria,
        prioridad: n.prioridad,
        resumen: n.resumen,
        detalle: n.detalle,
        escuadra: n.escuadra,
        registrado_por_username: u?.username ?? '—',
      };
    });

    const relevos = (relRows ?? []).map((r) => {
      const u = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
      return {
        id: r.id,
        fecha_hora: r.fecha_hora,
        escuadra_saliente: r.escuadra_saliente,
        escuadra_entrante: r.escuadra_entrante,
        entrega_nombre: r.entrega_nombre,
        recibe_nombre: r.recibe_nombre,
        actas_abiertas: r.actas_abiertas,
        unidades_operativas: r.unidades_operativas,
        checklist_json: Array.isArray(r.checklist_json) ? r.checklist_json : [],
        novedades: r.novedades,
        registrado_por_username: u?.username ?? '—',
      };
    });

    return NextResponse.json({
      novedades,
      relevos,
      contexto: {
        actasAbiertas: actasAbiertas ?? 0,
        unidadesDisponibles: unidadesDisp ?? 0,
        escuadraActiva: turnoActivo?.escuadra ?? null,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      modo?: 'novedad' | 'relevo';
      categoria?: string;
      prioridad?: string;
      resumen?: string;
      detalle?: string | null;
      escuadra?: string | null;
      escuadra_saliente?: string;
      escuadra_entrante?: string;
      entrega_nombre?: string;
      recibe_nombre?: string;
      checklist_json?: { item: string; ok: boolean; nota?: string }[];
      novedades?: string | null;
    };

    if (body.modo === 'relevo') {
      const { data, error } = await supabase.rpc('rpc_registrar_relevo', {
        p_escuadra_saliente: body.escuadra_saliente ?? '',
        p_escuadra_entrante: body.escuadra_entrante ?? '',
        p_entrega_nombre: body.entrega_nombre ?? '',
        p_recibe_nombre: body.recibe_nombre ?? '',
        p_checklist_json: body.checklist_json ?? [],
        p_novedades: body.novedades ?? null,
      });
      if (error) throw error;
      return NextResponse.json({
        id: data,
        mensaje: `Relevo de turno #${data} registrado correctamente.`,
      });
    }

    if (body.modo === 'novedad' || !body.modo) {
      const { data, error } = await supabase.rpc('rpc_registrar_novedad', {
        p_categoria: body.categoria ?? 'NOVEDAD_ESTACION',
        p_prioridad: body.prioridad ?? 'NORMAL',
        p_resumen: body.resumen ?? '',
        p_detalle: body.detalle ?? null,
        p_escuadra: body.escuadra ?? null,
      });
      if (error) throw error;
      return NextResponse.json({
        id: data,
        mensaje: 'Novedad anotada en el Libro de Cabina.',
      });
    }

    throw new HttpError(400, 'Tipo de registro no válido.');
  } catch (error) {
    return jsonError(error);
  }
}

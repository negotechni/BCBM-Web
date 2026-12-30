import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);

    const [
      { data: bomberos, error: bErr },
      { data: unidades, error: uErr },
      { data: permisos, error: pErr },
    ] = await Promise.all([
      supabase
        .from('bombero')
        .select('id, nombre, apellido, numero_carnet, rango, estado, compania, escuadra, operador_todas')
        .order('apellido')
        .order('nombre'),
      supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
      supabase.from('operador_unidad').select('bombero_id, unidad_id'),
    ]);

    if (bErr) throw bErr;
    if (uErr) throw uErr;
    if (pErr) throw pErr;

    const mapa = new Map<number, number[]>();
    for (const p of permisos ?? []) {
      const arr = mapa.get(p.bombero_id) ?? [];
      arr.push(p.unidad_id);
      mapa.set(p.bombero_id, arr);
    }

    const operadores = (bomberos ?? []).map((b) => ({
      ...b,
      unidades_autorizadas: mapa.get(b.id) ?? [],
    }));

    return NextResponse.json({
      operadores,
      unidades: unidades ?? [],
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      bombero_id?: number;
      todas?: boolean;
      unidades?: number[];
    };

    const { error } = await supabase.rpc('rpc_guardar_operador', {
      p_bombero_id: body.bombero_id,
      p_todas: Boolean(body.todas),
      p_unidades: Array.isArray(body.unidades) ? body.unidades : [],
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, mensaje: 'Autorizaciones de operador actualizadas.' });
  } catch (error) {
    return jsonError(error);
  }
}

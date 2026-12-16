import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      unidad_id?: number;
      equipo_id?: number;
      cantidad?: number;
      asignar?: boolean;
    };

    const { error } = await supabase.rpc('rpc_mover_equipo', {
      p_unidad_id: body.unidad_id,
      p_equipo_id: body.equipo_id,
      p_cantidad: body.cantidad,
      p_asignar: Boolean(body.asignar),
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: body.asignar ? 'Dotación asignada a la unidad.' : 'Dotación retirada de la unidad.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

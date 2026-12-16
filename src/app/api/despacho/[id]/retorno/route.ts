import { NextResponse } from 'next/server';
import { normalizarTimestamp } from '@/lib/domain/datetime';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de salida inválido.');

    const body = (await request.json()) as { fecha?: string };
    const { error } = await supabase.rpc('rpc_registrar_retorno', {
      p_salida_id: id,
      p_fecha: normalizarTimestamp(body.fecha),
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: 'Retorno registrado. La unidad y los tripulantes sin otra salida activa quedaron disponibles.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

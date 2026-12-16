import { NextResponse } from 'next/server';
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
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de emergencia inválido.');

    const body = (await request.json()) as {
      version?: number | null;
      descripcion_final?: string;
      resultado?: string;
    };

    const { error } = await supabase.rpc('rpc_cerrar_emergencia', {
      p_emergencia_id: id,
      p_version: body.version ?? null,
      p_descripcion_final: body.descripcion_final ?? null,
      p_resultado: body.resultado ?? null,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, mensaje: 'Emergencia cerrada correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

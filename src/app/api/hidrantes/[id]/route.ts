import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de hidrante inválido.');

    const { error } = await supabase.rpc('rpc_eliminar_hidrante', { p_id: id });
    if (error) throw error;
    return NextResponse.json({ ok: true, mensaje: 'Hidrante eliminado del mapa.' });
  } catch (error) {
    return jsonError(error);
  }
}

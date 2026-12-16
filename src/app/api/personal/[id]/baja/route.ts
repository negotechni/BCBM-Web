import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Selecciona un bombero válido.');
    }
    const body = (await request.json()) as { baja?: boolean };
    const baja = Boolean(body.baja);

    const { error } = await supabase.rpc('rpc_cambiar_baja_bombero', {
      p_id: id,
      p_baja: baja,
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: baja
        ? 'Bombero dado de baja. Su cuenta fue desactivada y su historial se conserva.'
        : 'Bombero reactivado. Si tenía cuenta, reactívala por separado en Usuarios.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

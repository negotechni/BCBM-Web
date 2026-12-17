import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { createServiceRoleClient } from '@/lib/supabase/server';

const BUCKET = 'bcbm-evidencias';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de evidencia inválido.');

    const { data: storagePath, error } = await supabase.rpc('rpc_eliminar_evidencia', {
      p_id: id,
    });
    if (error) throw error;

    if (typeof storagePath === 'string' && storagePath.length > 0) {
      const admin = createServiceRoleClient();
      await admin.storage.from(BUCKET).remove([storagePath]);
    }

    return NextResponse.json({ ok: true, mensaje: 'Evidencia eliminada del expediente.' });
  } catch (error) {
    return jsonError(error);
  }
}

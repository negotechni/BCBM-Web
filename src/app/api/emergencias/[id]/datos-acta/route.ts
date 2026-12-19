import { NextResponse } from 'next/server';
import type { FormatoActaOficial } from '@/lib/domain/actas-oficiales';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

const FORMATOS_VALIDOS = new Set<FormatoActaOficial>([
  'AMBULANCIA_M20',
  'AMBULANCIA_M19',
  'INCENDIOS',
  'OTRAS_EMERGENCIAS',
]);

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
      acta_formato?: FormatoActaOficial;
      acta_datos?: Record<string, unknown>;
    };

    if (!body.acta_formato || !FORMATOS_VALIDOS.has(body.acta_formato)) {
      throw new HttpError(400, 'Selecciona un formato de acta oficial válido.');
    }

    const { error } = await supabase.rpc('rpc_guardar_acta_oficial', {
      p_emergencia_id: id,
      p_acta_formato: body.acta_formato,
      p_acta_datos: body.acta_datos ?? {},
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: 'Acta oficial guardada correctamente.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

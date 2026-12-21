import { NextResponse } from 'next/server';
import { ESTADO_OPERATIVO_META } from '@/lib/domain/constants';
import type { EstadoOperativoEmergencia } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

async function actualizar(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'ID de emergencia inválido.');
    }

    const body = (await request.json()) as {
      estado_operativo?: string | null;
      nota?: string | null;
    };

    const rawEstado = (body.estado_operativo ?? '').trim().toUpperCase();
    if (rawEstado && !(rawEstado in ESTADO_OPERATIVO_META)) {
      throw new HttpError(400, `Estado operativo no reconocido: ${rawEstado}.`);
    }

    const { data, error } = await supabase.rpc('rpc_actualizar_estado_operativo_emergencia', {
      p_emergencia_id: id,
      p_estado_operativo: rawEstado || null,
      p_nota: body.nota?.trim() || null,
    });
    if (error) throw error;

    const etiqueta = rawEstado
      ? ESTADO_OPERATIVO_META[rawEstado as EstadoOperativoEmergencia].label
      : null;

    return NextResponse.json({
      ok: true,
      data,
      mensaje: etiqueta
        ? `Situación actualizada a "${etiqueta}".`
        : 'Situación operativa restablecida.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return actualizar(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return actualizar(request, context);
}

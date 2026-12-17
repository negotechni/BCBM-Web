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
      afectado_nombre?: string | null;
      afectado_cedula?: string | null;
      personas_atendidas?: number;
      personas_lesionadas?: number;
      personas_evacuadas?: number;
      personas_fallecidas?: number;
      hospital_codigo?: string | null;
      hospital_detalle?: string | null;
      causa_probable?: string | null;
      danos_estimados?: string | null;
      instituciones_apoyo?: string | null;
      jefe_turno_nombre?: string | null;
    };

    const { error } = await supabase.rpc('rpc_guardar_datos_acta', {
      p_emergencia_id: id,
      p_afectado_nombre: body.afectado_nombre ?? null,
      p_afectado_cedula: body.afectado_cedula ?? null,
      p_personas_atendidas: Number(body.personas_atendidas ?? 0),
      p_personas_lesionadas: Number(body.personas_lesionadas ?? 0),
      p_personas_evacuadas: Number(body.personas_evacuadas ?? 0),
      p_personas_fallecidas: Number(body.personas_fallecidas ?? 0),
      p_hospital_codigo: body.hospital_codigo ?? null,
      p_hospital_detalle: body.hospital_detalle ?? null,
      p_causa_probable: body.causa_probable ?? null,
      p_danos_estimados: body.danos_estimados ?? null,
      p_instituciones_apoyo: body.instituciones_apoyo ?? null,
      p_jefe_turno_nombre: body.jefe_turno_nombre ?? null,
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: 'Datos técnicos y legales del acta guardados correctamente.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

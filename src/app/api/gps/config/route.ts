import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const { data, error } = await supabase.rpc('rpc_obtener_gps_config');
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      traccar_activo: Boolean(row?.traccar_activo ?? true),
      traccar_token: String(row?.traccar_token ?? ''),
      actualizado_en: row?.actualizado_en ?? null,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      traccar_activo?: boolean;
      rotar_token?: boolean;
    };
    const { data, error } = await supabase.rpc('rpc_actualizar_gps_config', {
      p_traccar_activo: typeof body.traccar_activo === 'boolean' ? body.traccar_activo : null,
      p_rotar_token: Boolean(body.rotar_token),
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({
      ok: true,
      mensaje: body.rotar_token
        ? 'Token Traccar regenerado. Actualiza la URL en los teléfonos con Traccar Client.'
        : 'Configuración de Traccar Client actualizada.',
      traccar_activo: Boolean(row?.traccar_activo ?? true),
      traccar_token: String(row?.traccar_token ?? ''),
      actualizado_en: row?.actualizado_en ?? null,
    });
  } catch (error) {
    return jsonError(error);
  }
}

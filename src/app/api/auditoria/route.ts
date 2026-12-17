import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const { searchParams } = new URL(request.url);
    const tabla = (searchParams.get('tabla') || '').trim();
    const accion = (searchParams.get('accion') || '').trim().toUpperCase();
    const actor = (searchParams.get('actor') || '').trim();
    const desde = (searchParams.get('desde') || '').trim();
    const hasta = (searchParams.get('hasta') || '').trim();

    let query = supabase
      .from('audit_log')
      .select(
        'id, fecha_hora, tabla, accion, registro_id, actor_usuario_id, actor_username, actor_rol, datos_anteriores, datos_nuevos',
      )
      .order('fecha_hora', { ascending: false })
      .order('id', { ascending: false })
      .limit(150);

    if (tabla) query = query.eq('tabla', tabla);
    if (accion) query = query.eq('accion', accion);
    if (actor) query = query.ilike('actor_username', `%${actor}%`);
    if (desde) query = query.gte('fecha_hora', `${desde}T00:00:00`);
    if (hasta) query = query.lte('fecha_hora', `${hasta}T23:59:59`);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ registros: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

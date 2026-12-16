import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const { searchParams } = new URL(request.url);
    const grupo = searchParams.get('grupo');

    let query = supabase
      .from('opcion_catalogo')
      .select('id, version, grupo, nombre, activo')
      .order('nombre');
    if (grupo) query = query.eq('grupo', grupo);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ opciones: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      id?: number | null;
      version?: number;
      grupo?: string;
      nombre?: string;
      activo?: boolean;
    };

    const { data, error } = await supabase.rpc('rpc_guardar_opcion_catalogo', {
      p_id: body.id ?? null,
      p_version: body.version ?? 0,
      p_grupo: body.grupo ?? '',
      p_nombre: body.nombre ?? '',
      p_activo: body.activo !== false,
    });
    if (error) throw error;

    return NextResponse.json({ id: data, mensaje: 'Opción de catálogo guardada correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

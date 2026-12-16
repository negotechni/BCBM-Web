import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion();
    const { data, error } = await supabase
      .from('tipo_emergencia')
      .select('id, version, nombre')
      .order('nombre');
    if (error) throw error;
    return NextResponse.json({ tipos: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as { id?: number | null; version?: number; nombre?: string };

    const { data, error } = await supabase.rpc('rpc_guardar_tipo_emergencia', {
      p_id: body.id ?? null,
      p_version: body.version ?? 0,
      p_nombre: body.nombre ?? '',
    });
    if (error) throw error;
    return NextResponse.json({ id: data, mensaje: 'Tipo de emergencia guardado.' });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get('id'));
    const version = Number(searchParams.get('version') ?? '0');

    const { error } = await supabase.rpc('rpc_eliminar_tipo_emergencia', {
      p_id: id,
      p_version: version,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, mensaje: 'Tipo de emergencia eliminado.' });
  } catch (error) {
    return jsonError(error);
  }
}

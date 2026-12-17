import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { data, error } = await supabase
      .from('hidrante')
      .select('id, codigo, ubicacion, referencia, estado, latitud, longitud, observacion, actualizado_en')
      .order('codigo');
    if (error) throw error;
    return NextResponse.json({ hidrantes: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      id?: number | null;
      codigo?: string;
      ubicacion?: string;
      referencia?: string | null;
      estado?: string;
      latitud?: number;
      longitud?: number;
      observacion?: string | null;
    };

    const { data, error } = await supabase.rpc('rpc_guardar_hidrante', {
      p_id: body.id ?? null,
      p_codigo: body.codigo ?? '',
      p_ubicacion: body.ubicacion ?? '',
      p_referencia: body.referencia ?? null,
      p_estado: body.estado ?? 'OPERATIVO',
      p_latitud: body.latitud,
      p_longitud: body.longitud,
      p_observacion: body.observacion ?? null,
    });
    if (error) throw error;

    return NextResponse.json({
      id: data,
      mensaje: body.id ? 'Hidrante actualizado correctamente.' : 'Hidrante registrado en el mapa.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

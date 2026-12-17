import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';
import { obtenerResumenInicioEnriquecido } from '@/lib/supabase/inicio-data';

export async function GET() {
  try {
    const { supabase, sesion } = await exigirSesion();
    const data = await obtenerResumenInicioEnriquecido(supabase, sesion);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}

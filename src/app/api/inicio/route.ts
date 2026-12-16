import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion();
    const { data, error } = await supabase.rpc('rpc_inicio_resumen');
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}

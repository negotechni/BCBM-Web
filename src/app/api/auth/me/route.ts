import { NextResponse } from 'next/server';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export async function GET() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) {
    return NextResponse.json({ sesion: null }, { status: 401 });
  }
  return NextResponse.json({ sesion });
}

import { NextResponse } from 'next/server';
import { hoyManagua, sumarDias } from '@/lib/domain/datetime';
import { construirReporteEquipos } from '@/lib/domain/report-calculations';
import { validarRangoFechas } from '@/lib/domain/validations';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const hoy = hoyManagua();
    const desde = searchParams.get('desde') || hoy;
    const hasta = searchParams.get('hasta') || sumarDias(hoy, 30);

    validarRangoFechas(desde, hasta, 'Selecciona un período válido para mantenimiento.');

    const { data, error } = await supabase.rpc('rpc_reporte_equipos', {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) throw error;

    const reporte = construirReporteEquipos(data);
    return NextResponse.json({ reporte });
  } catch (error) {
    return jsonError(error);
  }
}

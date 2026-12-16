import { NextResponse } from 'next/server';
import { hoyManagua, primerDiaMesManagua } from '@/lib/domain/datetime';
import { resumenPersonal } from '@/lib/domain/report-calculations';
import type { ReportePersonalFila } from '@/lib/domain/types';
import { validarRangoFechas } from '@/lib/domain/validations';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde') || primerDiaMesManagua();
    const hasta = searchParams.get('hasta') || hoyManagua();
    validarRangoFechas(desde, hasta);

    const { data, error } = await supabase.rpc('rpc_reporte_personal', {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) throw error;

    const filas: ReportePersonalFila[] = (data ?? []).map((r: Record<string, unknown>) => ({
      persona: String(r.persona ?? ''),
      organizacion: String(r.organizacion ?? ''),
      emergencias: Number(r.emergencias ?? 0),
      otros_servicios: Number(r.otros_servicios ?? 0),
      participaciones: Number(r.participaciones ?? 0),
      porcentaje: Number(r.porcentaje ?? 0),
    }));

    return NextResponse.json({
      desde,
      hasta,
      filas,
      resumen: resumenPersonal(filas),
    });
  } catch (error) {
    return jsonError(error);
  }
}

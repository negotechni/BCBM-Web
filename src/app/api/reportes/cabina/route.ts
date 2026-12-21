import { NextResponse } from 'next/server';
import { hoyManagua, primerDiaMesManagua } from '@/lib/domain/datetime';
import { normalizarFilasCabina, resumenCabina } from '@/lib/domain/report-calculations';
import type { ReporteCabinaFila } from '@/lib/domain/types';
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

    const { data, error } = await supabase.rpc('rpc_reporte_cabina', {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) throw error;

    const filas: ReporteCabinaFila[] = normalizarFilasCabina(
      (data ?? []).map((r: Record<string, unknown>) => ({
        seccion: String(r.seccion ?? ''),
        grupo: String(r.grupo ?? ''),
        tipo: String(r.tipo ?? ''),
        cantidad: Number(r.cantidad ?? 0),
        total: Number(r.total ?? 0),
        porcentaje: Number(r.porcentaje ?? 0),
      })),
    );

    return NextResponse.json({
      desde,
      hasta,
      filas,
      resumen: resumenCabina(filas),
    });
  } catch (error) {
    return jsonError(error);
  }
}

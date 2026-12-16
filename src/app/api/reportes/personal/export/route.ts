import { NextResponse } from 'next/server';
import { hoyManagua, primerDiaMesManagua } from '@/lib/domain/datetime';
import type { ReportePersonalFila } from '@/lib/domain/types';
import { validarRangoFechas } from '@/lib/domain/validations';
import { generarExcelPersonal } from '@/lib/exports/excel';
import { generarPdfPersonal } from '@/lib/exports/pdf';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde') || primerDiaMesManagua();
    const hasta = searchParams.get('hasta') || hoyManagua();
    const formato = (searchParams.get('formato') || 'pdf').toLowerCase();
    const inline = searchParams.get('inline') === '1';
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

    const baseName = `BCBM-personal-${desde}-a-${hasta}`;

    if (formato === 'xlsx' || formato === 'excel') {
      const bytes = await generarExcelPersonal(filas, desde, hasta);
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        },
      });
    }

    const pdf = generarPdfPersonal(filas, desde, hasta);
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${baseName}.pdf"`,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

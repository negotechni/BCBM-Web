import { NextResponse } from 'next/server';
import { hoyManagua, primerDiaMesManagua } from '@/lib/domain/datetime';
import { normalizarFilasCabina } from '@/lib/domain/report-calculations';
import type { ReporteCabinaFila } from '@/lib/domain/types';
import { validarRangoFechas } from '@/lib/domain/validations';
import { generarCsvCabina } from '@/lib/exports/csv';
import { generarExcelCabina } from '@/lib/exports/excel';
import { generarPdfCabina } from '@/lib/exports/pdf';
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

    const baseName = `BCBM-cabina-${desde}-a-${hasta}`;

    if (formato === 'xlsx' || formato === 'excel') {
      const bytes = await generarExcelCabina(filas, desde, hasta);
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        },
      });
    }

    if (formato === 'csv') {
      const csv = generarCsvCabina(filas, desde, hasta);
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${baseName}.csv"`,
        },
      });
    }

    const pdf = generarPdfCabina(filas, desde, hasta);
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

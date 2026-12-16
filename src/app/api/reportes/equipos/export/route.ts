import { NextResponse } from 'next/server';
import { hoyManagua, sumarDias } from '@/lib/domain/datetime';
import { construirReporteEquipos } from '@/lib/domain/report-calculations';
import { validarRangoFechas } from '@/lib/domain/validations';
import { generarExcelEquipos } from '@/lib/exports/excel';
import { generarPdfEquipos } from '@/lib/exports/pdf';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const hoy = hoyManagua();
    const desde = searchParams.get('desde') || hoy;
    const hasta = searchParams.get('hasta') || sumarDias(hoy, 30);
    const formato = (searchParams.get('formato') || 'pdf').toLowerCase();
    const inline = searchParams.get('inline') === '1';

    validarRangoFechas(desde, hasta, 'Selecciona un período válido para mantenimiento.');

    const { data, error } = await supabase.rpc('rpc_reporte_equipos', {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) throw error;

    const reporte = construirReporteEquipos(data);
    const baseName = `BCBM-equipos-${reporte.hoy}`;

    if (formato === 'xlsx' || formato === 'excel') {
      const bytes = await generarExcelEquipos(reporte);
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        },
      });
    }

    const pdf = generarPdfEquipos(reporte);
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

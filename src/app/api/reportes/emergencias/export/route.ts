import { NextResponse } from 'next/server';
import { ESTADO_EMERGENCIA_LABELS, PRIORIDAD_LABELS } from '@/lib/domain/constants';
import { hoyManagua, primerDiaMesManagua } from '@/lib/domain/datetime';
import { construirReporteEmergencias } from '@/lib/domain/report-calculations';
import type { EstadoEmergenciaDb, PrioridadEmergencia, ReporteEmergenciaActa } from '@/lib/domain/types';
import { validarRangoFechas } from '@/lib/domain/validations';
import { generarExcelEmergencias } from '@/lib/exports/excel';
import { generarPdfEmergencias } from '@/lib/exports/pdf';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde') || primerDiaMesManagua();
    const hasta = searchParams.get('hasta') || hoyManagua();
    const tipoId = searchParams.get('tipoId') ? Number(searchParams.get('tipoId')) : null;
    const prioridad = (searchParams.get('prioridad') || '') as PrioridadEmergencia | '';
    const estado = (searchParams.get('estado') || '') as EstadoEmergenciaDb | '';
    const formato = (searchParams.get('formato') || 'pdf').toLowerCase();
    const inline = searchParams.get('inline') === '1';

    validarRangoFechas(desde, hasta, 'Selecciona fechas válidas: Desde no puede ser posterior a Hasta.');

    const [{ data, error }, { data: tipos }] = await Promise.all([
      supabase.rpc('rpc_reporte_emergencias', {
        p_desde: desde,
        p_hasta: hasta,
        p_tipo_id: tipoId,
        p_prioridad: prioridad || null,
        p_estado: estado || null,
      }),
      supabase.from('tipo_emergencia').select('id, nombre'),
    ]);
    if (error) throw error;

    const raw = data as {
      generado: string;
      abiertasAnteriores: number;
      actas: ReporteEmergenciaActa[];
    };

    const tipoNombre = tipoId
      ? (tipos ?? []).find((t) => t.id === tipoId)?.nombre ?? 'Todos'
      : 'Todos';

    const reporte = construirReporteEmergencias({
      desde,
      hasta,
      tipoFiltro: tipoNombre,
      prioridadFiltro: prioridad ? PRIORIDAD_LABELS[prioridad] : 'Todas',
      estadoFiltro: estado ? ESTADO_EMERGENCIA_LABELS[estado] : 'Todos',
      generado: raw.generado,
      abiertasAnteriores: Number(raw.abiertasAnteriores ?? 0),
      actas: raw.actas ?? [],
    });

    const baseName = `BCBM-emergencias-${desde}-a-${hasta}`;

    if (formato === 'xlsx' || formato === 'excel') {
      const bytes = await generarExcelEmergencias(reporte);
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        },
      });
    }

    const pdf = generarPdfEmergencias(reporte);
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

import { NextResponse } from 'next/server';
import { generarActaOficialPdf } from '@/lib/exports/acta-oficial-pdf';
import type { EmergenciaRow } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de emergencia inválido.');

    const { searchParams } = new URL(request.url);
    const descargar = searchParams.get('download') === '1';

    const [{ data: row, error }, salidas, { data: evRows }] = await Promise.all([
      supabase
        .from('emergencia')
        .select(
          `id, version, tipo_id, direccion, descripcion, prioridad, estado, fecha_hora, fecha_cierre,
           registrado_por, numero_acta, escuadra, solicitante, telefono, descripcion_final, resultado,
           latitud, longitud, afectado_nombre, afectado_cedula, personas_atendidas, personas_lesionadas,
           personas_evacuadas, personas_fallecidas, hospital_codigo, hospital_detalle, causa_probable,
           danos_estimados, instituciones_apoyo, jefe_turno_nombre, acta_formato, acta_datos,
           tipo:tipo_id(nombre),
           usuario:registrado_por(username)`,
        )
        .eq('id', id)
        .maybeSingle(),
      consultarSalidas(supabase, { emergenciaIds: [id] }),
      supabase
        .from('evidencia_adjunto')
        .select('nombre_archivo, descripcion, subido_en, usuario:subido_por(username)')
        .eq('entidad', 'EMERGENCIA')
        .eq('entidad_id', id)
        .order('subido_en', { ascending: false }),
    ]);

    if (error) throw error;
    if (!row) throw new HttpError(404, 'El acta solicitada no existe.');

    const t = Array.isArray(row.tipo) ? row.tipo[0] : row.tipo;
    const u = Array.isArray(row.usuario) ? row.usuario[0] : row.usuario;

    const acta: EmergenciaRow = {
      ...row,
      tipo_nombre: t?.nombre ?? null,
      registrado_por_username: u?.username ?? null,
      salidas,
    };

    const evidencias = (evRows ?? []).map((ev) => {
      const eu = Array.isArray(ev.usuario) ? ev.usuario[0] : ev.usuario;
      return {
        nombre_archivo: ev.nombre_archivo,
        descripcion: ev.descripcion,
        subido_en: ev.subido_en,
        subido_por_username: eu?.username ?? '—',
      };
    });

    const pdfBuffer = generarActaOficialPdf(acta, evidencias);
    const safeRef = (acta.numero_acta || `acta-${acta.id}`).replace(/[^a-zA-Z0-9_-]/g, '_');

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${descargar ? 'attachment' : 'inline'}; filename="BCBM-Acta-${safeRef}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

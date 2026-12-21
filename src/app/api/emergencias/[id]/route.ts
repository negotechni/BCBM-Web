import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID de emergencia inválido.');

    const [{ data: row, error }, salidas, { data: asigRows, error: aErr }] = await Promise.all([
      supabase
        .from('emergencia')
        .select(
          `id, version, tipo_id, direccion, descripcion, prioridad, estado,
           estado_operativo, estado_operativo_nota, estado_operativo_actualizado_en,
           fecha_hora, fecha_cierre,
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
        .from('asignacion')
        .select('id, fecha_asignacion, unidad:unidad_id(codigo), bombero:bombero_id(nombre, apellido)')
        .eq('emergencia_id', id)
        .order('id'),
    ]);

    if (error) throw error;
    if (aErr) throw aErr;
    if (!row) throw new HttpError(404, 'La emergencia ya no existe.');

    const t = Array.isArray(row.tipo) ? row.tipo[0] : row.tipo;
    const u = Array.isArray(row.usuario) ? row.usuario[0] : row.usuario;

    const asignaciones_legadas = (asigRows ?? []).map((a) => {
      const un = Array.isArray(a.unidad) ? a.unidad[0] : a.unidad;
      const bo = Array.isArray(a.bombero) ? a.bombero[0] : a.bombero;
      return {
        id: a.id,
        fecha_asignacion: a.fecha_asignacion,
        unidad_codigo: un?.codigo ?? '—',
        bombero_nombre: bo?.nombre ?? '—',
        bombero_apellido: bo?.apellido ?? '',
      };
    });

    return NextResponse.json({
      emergencia: {
        ...row,
        tipo_nombre: t?.nombre ?? null,
        registrado_por_username: u?.username ?? null,
        salidas,
        asignaciones_legadas,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    const { searchParams } = new URL(request.url);
    const version = Number(searchParams.get('version') ?? '0');

    const { error } = await supabase.rpc('rpc_eliminar_emergencia', {
      p_id: id,
      p_version: version,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, mensaje: 'Emergencia eliminada.' });
  } catch (error) {
    return jsonError(error);
  }
}

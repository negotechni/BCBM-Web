import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);

    const [
      { data: emRows, error: eErr },
      { data: unidades, error: uErr },
      { data: turnoRow },
      salidasEmergActivas,
      salidasOtrosActivas,
    ] = await Promise.all([
      supabase
        .from('emergencia')
        .select(
          'id, numero_acta, direccion, descripcion, prioridad, estado, estado_operativo, estado_operativo_nota, fecha_hora, escuadra, latitud, longitud, tipo:tipo_id(nombre)',
        )
        .neq('estado', 'CERRADA')
        .order('fecha_hora', { ascending: false })
        .limit(20),
      supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
      supabase
        .from('turno_guardia')
        .select('id, fecha, escuadra, iniciado_en')
        .eq('activo', true)
        .maybeSingle(),
      consultarSalidas(supabase, { otros: false, activas: true }),
      consultarSalidas(supabase, { otros: true, activas: true }),
    ]);

    if (eErr) throw eErr;
    if (uErr) throw uErr;

    let presentesCount = 0;
    if (turnoRow) {
      const { count } = await supabase
        .from('turno_asistencia')
        .select('id', { count: 'exact', head: true })
        .eq('turno_id', turnoRow.id)
        .eq('estado', 'PRESENTE');
      presentesCount = count ?? 0;
    }

    const emergenciasActivas = (emRows ?? []).map((e) => {
      const t = Array.isArray(e.tipo) ? e.tipo[0] : e.tipo;
      return {
        id: e.id,
        numero_acta: e.numero_acta,
        tipo_nombre: t?.nombre ?? 'Sin clasificar',
        direccion: e.direccion,
        prioridad: e.prioridad,
        estado: e.estado,
        estado_operativo: e.estado_operativo ?? null,
        estado_operativo_nota: e.estado_operativo_nota ?? null,
        fecha_hora: e.fecha_hora,
        escuadra: e.escuadra,
        latitud: e.latitud,
        longitud: e.longitud,
      };
    });

    return NextResponse.json({
      emergenciasActivas,
      salidasEmergencia: salidasEmergActivas,
      salidasOtros: salidasOtrosActivas,
      unidades: unidades ?? [],
      turnoActivo: turnoRow ? { ...turnoRow, presentesCount } : null,
    });
  } catch (error) {
    return jsonError(error);
  }
}

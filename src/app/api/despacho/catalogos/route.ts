import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);

    const [
      { data: unidades, error: uErr },
      { data: personal, error: pErr },
      { data: emergencias, error: eErr },
      { data: opUnidades, error: opErr },
      { data: catalogos, error: cErr },
      { data: turnoRow },
    ] = await Promise.all([
      supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
      supabase
        .from('bombero')
        .select('id, nombre, apellido, numero_carnet, rango, compania, escuadra, operador_todas')
        .eq('estado', 'DISPONIBLE')
        .order('nombre')
        .order('apellido'),
      supabase
        .from('emergencia')
        .select('id, numero_acta, direccion, estado')
        .neq('estado', 'CERRADA')
        .order('fecha_hora', { ascending: false }),
      supabase.from('operador_unidad').select('bombero_id, unidad_id'),
      supabase
        .from('opcion_catalogo')
        .select('grupo, nombre')
        .in('grupo', ['DEPARTAMENTO', 'TIPO_SERVICIO'])
        .eq('activo', true)
        .order('nombre'),
      supabase
        .from('turno_guardia')
        .select('id, fecha, escuadra, activo, iniciado_en, cerrado_en, observaciones')
        .eq('activo', true)
        .maybeSingle(),
    ]);

    if (uErr) throw uErr;
    if (pErr) throw pErr;
    if (eErr) throw eErr;
    if (opErr) throw opErr;
    if (cErr) throw cErr;

    let turnoActivo = null;
    if (turnoRow) {
      const { data: presentes } = await supabase
        .from('turno_asistencia')
        .select('bombero_id')
        .eq('turno_id', turnoRow.id)
        .eq('estado', 'PRESENTE');
      turnoActivo = {
        ...turnoRow,
        presentesIds: (presentes ?? []).map((p) => p.bombero_id),
      };
    }

    const operadorTodasIds = (personal ?? []).filter((b) => b.operador_todas).map((b) => b.id);
    const operadorUnidades: Record<number, number[]> = {};
    for (const row of opUnidades ?? []) {
      operadorUnidades[row.bombero_id] = [...(operadorUnidades[row.bombero_id] ?? []), row.unidad_id];
    }

    return NextResponse.json({
      unidades: unidades ?? [],
      personal: (personal ?? []).map((b) => ({
        id: b.id,
        nombre: `${b.nombre} ${b.apellido}`,
        numero_carnet: b.numero_carnet,
        rango: b.rango,
        compania: b.compania,
        escuadra: b.escuadra as 'A' | 'B' | null,
      })),
      emergencias: emergencias ?? [],
      operadorTodasIds,
      operadorUnidades,
      departamentos: (catalogos ?? []).filter((c) => c.grupo === 'DEPARTAMENTO').map((c) => c.nombre),
      tiposServicio: (catalogos ?? []).filter((c) => c.grupo === 'TIPO_SERVICIO').map((c) => c.nombre),
      turnoActivo,
    });
  } catch (error) {
    return jsonError(error);
  }
}

import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { sesion, supabase } = await exigirSesion();

    const [
      { data: unidades, error: uErr },
      { data: equipos, error: eErr },
      { data: dotaciones, error: dErr },
      { data: tiposUnidad, error: tErr },
    ] = await Promise.all([
      supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
      supabase.from('equipo').select('id, nombre, categoria, cantidad, estado, ultimo_mantenimiento').order('nombre'),
      supabase
        .from('dotacion_equipo')
        .select('id, equipo_id, unidad_id, cantidad, equipo:equipo_id(nombre, categoria, estado), unidad:unidad_id(codigo)'),
      supabase
        .from('opcion_catalogo')
        .select('nombre')
        .eq('grupo', 'TIPO_UNIDAD')
        .eq('activo', true)
        .order('nombre'),
    ]);

    if (uErr) throw uErr;
    if (eErr) throw eErr;
    if (dErr) throw dErr;
    if (tErr) throw tErr;

    const asignadoPorEquipo = new Map<number, number>();
    const dotacionPlano = (dotaciones ?? []).map((d) => {
      const eq = Array.isArray(d.equipo) ? d.equipo[0] : d.equipo;
      const un = Array.isArray(d.unidad) ? d.unidad[0] : d.unidad;
      asignadoPorEquipo.set(d.equipo_id, (asignadoPorEquipo.get(d.equipo_id) ?? 0) + d.cantidad);
      return {
        id: d.id,
        equipo_id: d.equipo_id,
        unidad_id: d.unidad_id,
        cantidad: d.cantidad,
        equipo_nombre: eq?.nombre ?? '—',
        equipo_categoria: eq?.categoria ?? '—',
        equipo_estado: eq?.estado ?? 'OPERATIVO',
        unidad_codigo: un?.codigo ?? '—',
      };
    });

    const equiposConDisponibilidad = (equipos ?? []).map((e) => {
      const asignado = asignadoPorEquipo.get(e.id) ?? 0;
      const disponible = e.estado === 'OPERATIVO' ? Math.max(0, e.cantidad - asignado) : 0;
      return { ...e, asignado, disponible };
    });

    return NextResponse.json({
      rol: sesion.rol,
      unidades: unidades ?? [],
      equipos: equiposConDisponibilidad,
      dotaciones: dotacionPlano,
      tiposUnidad: (tiposUnidad ?? []).map((t) => t.nombre),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      id?: number | null;
      codigo?: string;
      tipo?: string;
      estado?: string;
    };

    const { data, error } = await supabase.rpc('rpc_guardar_unidad', {
      p_id: body.id ?? null,
      p_codigo: body.codigo ?? '',
      p_tipo: body.tipo ?? '',
      p_estado: body.estado ?? 'DISPONIBLE',
    });
    if (error) throw error;

    return NextResponse.json({ id: data, mensaje: 'Unidad guardada correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { sesion, supabase } = await exigirSesion();

    const [
      { data: equipos, error: eErr },
      { data: dotaciones, error: dErr },
      { data: categorias, error: cErr },
    ] = await Promise.all([
      supabase
        .from('equipo')
        .select('id, nombre, categoria, cantidad, estado, ultimo_mantenimiento')
        .order('nombre'),
      supabase
        .from('dotacion_equipo')
        .select('equipo_id, cantidad, unidad:unidad_id(codigo)'),
      supabase
        .from('opcion_catalogo')
        .select('nombre')
        .eq('grupo', 'CATEGORIA_EQUIPO')
        .eq('activo', true)
        .order('nombre'),
    ]);

    if (eErr) throw eErr;
    if (dErr) throw dErr;
    if (cErr) throw cErr;

    const porEquipo = new Map<number, { suma: number; unidades: string[] }>();
    for (const d of dotaciones ?? []) {
      const un = Array.isArray(d.unidad) ? d.unidad[0] : d.unidad;
      const cur = porEquipo.get(d.equipo_id) ?? { suma: 0, unidades: [] };
      cur.suma += d.cantidad;
      if (un?.codigo) cur.unidades.push(`${un.codigo} (${d.cantidad})`);
      porEquipo.set(d.equipo_id, cur);
    }

    const lista = (equipos ?? []).map((e) => {
      const info = porEquipo.get(e.id);
      const asignado = info?.suma ?? 0;
      const disponible = e.estado === 'OPERATIVO' ? Math.max(0, e.cantidad - asignado) : 0;
      const unidades_asignadas =
        info && info.unidades.length > 0 ? info.unidades.sort().join(', ') : 'Sin unidad';
      return { ...e, asignado, disponible, unidades_asignadas };
    });

    return NextResponse.json({
      rol: sesion.rol,
      equipos: lista,
      categorias: (categorias ?? []).map((c) => c.nombre),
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
      nombre?: string;
      categoria?: string;
      cantidad?: number;
      estado?: string;
    };

    const { data, error } = await supabase.rpc('rpc_guardar_equipo', {
      p_id: body.id ?? null,
      p_nombre: body.nombre ?? '',
      p_categoria: body.categoria ?? '',
      p_cantidad: Number(body.cantidad),
      p_estado: body.estado ?? 'OPERATIVO',
    });
    if (error) throw error;

    return NextResponse.json({ id: data, mensaje: 'Equipo guardado correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

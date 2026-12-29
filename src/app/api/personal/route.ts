import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { sesion, supabase } = await exigirSesion();

    const [{ data: bomberos, error: bErr }, { data: catalogos, error: cErr }] = await Promise.all([
      supabase
        .from('bombero')
        .select('id, nombre, apellido, cedula, numero_carnet, rango, telefono, fecha_ingreso, estado, compania, escuadra, operador_todas')
        .order('apellido')
        .order('nombre'),
      supabase
        .from('opcion_catalogo')
        .select('grupo, nombre')
        .in('grupo', ['RANGO', 'COMPANIA'])
        .eq('activo', true)
        .order('nombre'),
    ]);

    if (bErr) throw bErr;
    if (cErr) throw cErr;

    const rangos = (catalogos ?? []).filter((c) => c.grupo === 'RANGO').map((c) => c.nombre);
    const companias = (catalogos ?? []).filter((c) => c.grupo === 'COMPANIA').map((c) => c.nombre);

    return NextResponse.json({
      rol: sesion.rol,
      bomberos: bomberos ?? [],
      rangos,
      companias,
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
      apellido?: string;
      cedula?: string | null;
      numero_carnet?: string | null;
      rango?: string;
      telefono?: string | null;
      fecha_ingreso?: string;
      compania?: string | null;
      escuadra?: string | null;
    };

    const { data, error } = await supabase.rpc('rpc_guardar_bombero', {
      p_id: body.id ?? null,
      p_nombre: body.nombre ?? '',
      p_apellido: body.apellido ?? '',
      p_cedula: body.cedula ?? null,
      p_rango: body.rango ?? '',
      p_telefono: body.telefono ?? null,
      p_fecha_ingreso: body.fecha_ingreso ?? null,
      p_compania: body.compania ?? null,
      p_escuadra: body.escuadra ?? null,
      p_numero_carnet: body.numero_carnet ?? null,
    });
    if (error) throw error;

    return NextResponse.json({ id: data, mensaje: 'Datos del bombero guardados correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

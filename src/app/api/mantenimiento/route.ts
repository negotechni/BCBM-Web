import { NextResponse } from 'next/server';
import { hoyManagua, sumarDias } from '@/lib/domain/datetime';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

export async function GET(request: Request) {
  try {
    const { sesion, supabase } = await exigirSesion();
    const { searchParams } = new URL(request.url);
    const equipoId = searchParams.get('equipoId');

    const { data: equipos, error: eErr } = await supabase
      .from('equipo')
      .select('id, nombre, categoria, cantidad, estado, ultimo_mantenimiento')
      .order('nombre');
    if (eErr) throw eErr;

    let historial: {
      id: number;
      equipo_id: number;
      fecha: string;
      descripcion: string;
      proxima_fecha: string | null;
      registrado_por: number;
      registrado_por_username: string;
    }[] = [];

    if (equipoId && Number(equipoId) > 0) {
      const { data: rows, error: hErr } = await supabase
        .from('mantenimiento_equipo')
        .select('id, equipo_id, fecha, descripcion, proxima_fecha, registrado_por, usuario:registrado_por(username)')
        .eq('equipo_id', Number(equipoId))
        .order('fecha', { ascending: false })
        .order('id', { ascending: false });
      if (hErr) throw hErr;
      historial = (rows ?? []).map((r) => {
        const u = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
        return {
          id: r.id,
          equipo_id: r.equipo_id,
          fecha: r.fecha,
          descripcion: r.descripcion,
          proxima_fecha: r.proxima_fecha,
          registrado_por: r.registrado_por,
          registrado_por_username: u?.username ?? `#${r.registrado_por}`,
        };
      });
    }

    // Alertas globales de vencimientos y próximos 30 días usando última programación por equipo
    const hoy = hoyManagua();
    const limite = sumarDias(hoy, 30);
    const { data: todosMant } = await supabase
      .from('mantenimiento_equipo')
      .select('id, equipo_id, fecha, proxima_fecha, descripcion, equipo:equipo_id(nombre, estado)')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false });

    const ultimaPorEquipo = new Map<
      number,
      { equipo_id: number; equipo_nombre: string; fecha: string; proxima_fecha: string | null; descripcion: string }
    >();
    for (const m of todosMant ?? []) {
      if (ultimaPorEquipo.has(m.equipo_id)) continue;
      const eq = Array.isArray(m.equipo) ? m.equipo[0] : m.equipo;
      if (!eq || eq.estado === 'BAJA') continue;
      ultimaPorEquipo.set(m.equipo_id, {
        equipo_id: m.equipo_id,
        equipo_nombre: eq.nombre,
        fecha: m.fecha,
        proxima_fecha: m.proxima_fecha,
        descripcion: m.descripcion,
      });
    }

    const alertas = Array.from(ultimaPorEquipo.values())
      .filter((x) => x.proxima_fecha !== null && x.proxima_fecha <= limite)
      .map((x) => ({
        ...x,
        vencido: (x.proxima_fecha ?? '') < hoy,
      }))
      .sort((a, b) => (a.proxima_fecha ?? '').localeCompare(b.proxima_fecha ?? ''));

    return NextResponse.json({
      rol: sesion.rol,
      equipos: equipos ?? [],
      historial,
      alertas,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN']);
    const body = (await request.json()) as {
      equipo_id?: number;
      fecha?: string;
      descripcion?: string;
      proxima_fecha?: string | null;
    };

    const { data, error } = await supabase.rpc('rpc_registrar_mantenimiento', {
      p_equipo_id: body.equipo_id,
      p_fecha: body.fecha,
      p_descripcion: body.descripcion ?? '',
      p_proxima_fecha: body.proxima_fecha || null,
    });
    if (error) throw error;

    return NextResponse.json({ id: data, mensaje: 'Mantenimiento registrado correctamente.' });
  } catch (error) {
    return jsonError(error);
  }
}

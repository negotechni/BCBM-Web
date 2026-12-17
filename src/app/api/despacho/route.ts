import { NextResponse } from 'next/server';
import { mesAnioActualManagua, normalizarTimestamp, rangoMesTimestamp } from '@/lib/domain/datetime';
import { notificarDespachoUnidad } from '@/lib/notifications/telegram';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const actaId = searchParams.get('actaId') ? Number(searchParams.get('actaId')) : null;
    const otros = searchParams.get('otros') === 'true';
    const activas = searchParams.get('activas') === 'true';
    const actual = mesAnioActualManagua();
    const mes = Number(searchParams.get('mes') || actual.mes);
    const anio = Number(searchParams.get('anio') || actual.anio);

    if (actaId) {
      const salidas = await consultarSalidas(supabase, { emergenciaIds: [actaId] });
      return NextResponse.json({ salidas });
    }

    const { desde, hasta } = rangoMesTimestamp(anio, mes);
    const salidas = await consultarSalidas(supabase, { otros, activas, desde, hasta });
    return NextResponse.json({ salidas });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { sesion, supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      otros?: boolean;
      emergencia_id?: number;
      escuadra_departamento?: string;
      tipo_servicio?: string;
      detalle?: string;
      unidad_id?: number;
      operador_id?: number;
      jefe_id?: number | null;
      participantes?: number[];
      salida?: string;
    };

    const salidaTs = normalizarTimestamp(body.salida);

    if (body.otros) {
      const { data, error } = await supabase.rpc('rpc_registrar_servicio', {
        p_escuadra_departamento: body.escuadra_departamento ?? '',
        p_tipo: body.tipo_servicio ?? '',
        p_detalle: body.detalle ?? '',
        p_unidad_id: body.unidad_id,
        p_operador_id: body.operador_id,
        p_jefe_id: body.jefe_id ?? null,
        p_participantes: body.participantes ?? [],
        p_salida: salidaTs,
      });
      if (error) throw error;
      return NextResponse.json({
        id: data,
        mensaje: `Salida de servicio #${data} registrada. La unidad está en servicio.`,
      });
    }

    const { data, error } = await supabase.rpc('rpc_asignar_unidad', {
      p_emergencia_id: body.emergencia_id,
      p_unidad_id: body.unidad_id,
      p_operador_id: body.operador_id,
      p_jefe_id: body.jefe_id ?? null,
      p_participantes: body.participantes ?? [],
      p_salida: salidaTs,
    });
    if (error) throw error;

    if (typeof data === 'number') {
      await notificarDespachoUnidad(data, sesion.id);
    }

    return NextResponse.json({
      id: data,
      mensaje: `Salida #${data} registrada. La unidad está en emergencia.`,
    });
  } catch (error) {
    return jsonError(error);
  }
}

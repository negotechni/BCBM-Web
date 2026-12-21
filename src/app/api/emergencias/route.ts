import { NextResponse } from 'next/server';
import { mesAnioActualManagua, normalizarTimestamp, rangoMesTimestamp } from '@/lib/domain/datetime';
import { notificarNuevaEmergencia } from '@/lib/notifications/telegram';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const actual = mesAnioActualManagua();
    const mes = Number(searchParams.get('mes') || actual.mes);
    const anio = Number(searchParams.get('anio') || actual.anio);
    const estado = searchParams.get('estado') || '';
    const tipoId = searchParams.get('tipoId') ? Number(searchParams.get('tipoId')) : null;
    const numero = (searchParams.get('numero') || '').trim().toLowerCase();
    const escuadra = (searchParams.get('escuadra') || '').trim().toLowerCase();

    const { desde, hasta } = rangoMesTimestamp(anio, mes);

    let query = supabase
      .from('emergencia')
      .select(
        `id, version, tipo_id, direccion, descripcion, prioridad, estado,
         estado_operativo, estado_operativo_nota, estado_operativo_actualizado_en,
         fecha_hora, fecha_cierre,
         registrado_por, numero_acta, escuadra, solicitante, telefono, descripcion_final, resultado,
         latitud, longitud, acta_formato,
         tipo:tipo_id(nombre),
         usuario:registrado_por(username)`,
      )
      .gte('fecha_hora', desde)
      .lt('fecha_hora', hasta)
      .order('fecha_hora', { ascending: false })
      .order('id', { ascending: false });

    if (estado) query = query.eq('estado', estado);
    if (tipoId) query = query.eq('tipo_id', tipoId);

    const [{ data: rows, error: eErr }, { data: tipos, error: tErr }, { data: escRows }] =
      await Promise.all([
        query,
        supabase.from('tipo_emergencia').select('id, version, nombre').order('nombre'),
        supabase.from('emergencia').select('escuadra').not('escuadra', 'is', null),
      ]);

    if (eErr) throw eErr;
    if (tErr) throw tErr;

    let filtradas = (rows ?? []).map((r) => {
      const t = Array.isArray(r.tipo) ? r.tipo[0] : r.tipo;
      const u = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
      return {
        id: r.id,
        version: r.version,
        tipo_id: r.tipo_id,
        tipo_nombre: t?.nombre ?? null,
        direccion: r.direccion,
        descripcion: r.descripcion,
        prioridad: r.prioridad,
        estado: r.estado,
        estado_operativo: r.estado_operativo ?? null,
        estado_operativo_nota: r.estado_operativo_nota ?? null,
        estado_operativo_actualizado_en: r.estado_operativo_actualizado_en ?? null,
        fecha_hora: r.fecha_hora,
        fecha_cierre: r.fecha_cierre,
        registrado_por: r.registrado_por,
        registrado_por_username: u?.username ?? null,
        numero_acta: r.numero_acta,
        escuadra: r.escuadra,
        solicitante: r.solicitante,
        telefono: r.telefono,
        descripcion_final: r.descripcion_final,
        resultado: r.resultado,
        latitud: r.latitud,
        longitud: r.longitud,
        acta_formato: r.acta_formato ?? null,
      };
    });

    if (numero) {
      filtradas = filtradas.filter((r) => {
        const ref = (r.numero_acta ?? `#${r.id}`).toLowerCase();
        return ref === numero || ref.includes(numero);
      });
    }
    if (escuadra) {
      filtradas = filtradas.filter((r) => (r.escuadra ?? '').trim().toLowerCase() === escuadra);
    }

    const ids = filtradas.map((r) => r.id);
    const salidas = await consultarSalidas(supabase, { emergenciaIds: ids });
    const salidasPorActa = new Map<number, typeof salidas>();
    for (const s of salidas) {
      if (s.emergencia_id !== null) {
        const arr = salidasPorActa.get(s.emergencia_id) ?? [];
        arr.push(s);
        salidasPorActa.set(s.emergencia_id, arr);
      }
    }

    const escuadras = Array.from(
      new Set(
        (escRows ?? [])
          .map((x) => (x.escuadra ?? '').trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b, 'es'));

    return NextResponse.json({
      emergencias: filtradas.map((r) => ({ ...r, salidas: salidasPorActa.get(r.id) ?? [] })),
      tipos: tipos ?? [],
      escuadras,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { sesion, supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      id?: number | null;
      version?: number;
      numero_acta?: string | null;
      fecha_hora?: string;
      escuadra?: string | null;
      solicitante?: string | null;
      telefono?: string | null;
      direccion?: string | null;
      descripcion?: string | null;
      tipo_id?: number | null;
      prioridad?: string | null;
      latitud?: number | null;
      longitud?: number | null;
      despacho?: {
        unidadId: number;
        operadorId: number;
        jefeId?: number | null;
        participantes?: number[];
        salida: string;
      } | null;
    };

    const despachoPayload = body.despacho
      ? {
          unidadId: body.despacho.unidadId,
          operadorId: body.despacho.operadorId,
          jefeId: body.despacho.jefeId ?? null,
          participantes: body.despacho.participantes ?? [],
          salida: normalizarTimestamp(body.despacho.salida),
        }
      : null;

    const { data, error } = await supabase.rpc('rpc_guardar_emergencia', {
      p_id: body.id ?? null,
      p_version: body.version ?? 0,
      p_numero_acta: body.numero_acta ?? null,
      p_fecha_hora: normalizarTimestamp(body.fecha_hora),
      p_escuadra: body.escuadra ?? null,
      p_solicitante: body.solicitante ?? null,
      p_telefono: body.telefono ?? null,
      p_direccion: body.direccion ?? null,
      p_descripcion: body.descripcion ?? null,
      p_tipo_id: body.tipo_id ?? null,
      p_prioridad: body.prioridad ?? null,
      p_latitud: body.latitud ?? null,
      p_longitud: body.longitud ?? null,
      p_despacho: despachoPayload,
    });
    if (error) throw error;

    if (!body.id && typeof data === 'number') {
      await notificarNuevaEmergencia(data, sesion.id);
    }

    return NextResponse.json({
      id: data,
      mensaje: body.id ? 'Acta actualizada correctamente.' : 'Emergencia registrada correctamente.',
    });
  } catch (error) {
    return jsonError(error);
  }
}

import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

export async function GET(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const { searchParams } = new URL(request.url);
    const incluirCerradas = searchParams.get('incluirCerradas') === 'true';

    let emQuery = supabase
      .from('emergencia')
      .select(
        'id, numero_acta, direccion, descripcion, prioridad, estado, fecha_hora, escuadra, solicitante, telefono, latitud, longitud, tipo:tipo_id(nombre)',
      )
      .order('fecha_hora', { ascending: false })
      .limit(incluirCerradas ? 80 : 60);

    if (!incluirCerradas) {
      emQuery = emQuery.neq('estado', 'CERRADA');
    }

    const [
      { data: emRows, error: eErr },
      { data: hidrantes, error: hErr },
      { data: ubRows, error: gErr },
    ] = await Promise.all([
      emQuery,
      supabase
        .from('hidrante')
        .select('id, codigo, ubicacion, referencia, estado, latitud, longitud, observacion, actualizado_en')
        .order('codigo'),
      supabase
        .from('unidad_ubicacion')
        .select(
          'unidad_id, activo, fuente, latitud, longitud, velocidad_kmh, rumbo, precision_m, bateria_pct, actualizado_en, unidad:unidad_id(codigo, tipo, estado), usuario:reportado_por(username)',
        )
        .eq('activo', true)
        .order('actualizado_en', { ascending: false }),
    ]);

    if (eErr) throw eErr;
    if (hErr) throw hErr;
    if (gErr) throw gErr;

    const ids = (emRows ?? []).map((e) => e.id);
    const salidas = await consultarSalidas(supabase, { emergenciaIds: ids });
    const salidasPorEm = new Map<number, typeof salidas>();
    for (const s of salidas) {
      if (s.emergencia_id !== null) {
        const list = salidasPorEm.get(s.emergencia_id) ?? [];
        list.push(s);
        salidasPorEm.set(s.emergencia_id, list);
      }
    }

    const emergencias = (emRows ?? []).map((e) => {
      const t = Array.isArray(e.tipo) ? e.tipo[0] : e.tipo;
      return {
        id: e.id,
        numero_acta: e.numero_acta,
        tipo_nombre: t?.nombre ?? 'Sin clasificar',
        direccion: e.direccion,
        descripcion: e.descripcion,
        prioridad: e.prioridad,
        estado: e.estado,
        fecha_hora: e.fecha_hora,
        escuadra: e.escuadra,
        solicitante: e.solicitante,
        telefono: e.telefono,
        latitud: e.latitud,
        longitud: e.longitud,
        salidas: salidasPorEm.get(e.id) ?? [],
      };
    });

    const ubicacionesUnidades = (ubRows ?? []).map((r) => {
      const u = Array.isArray(r.unidad) ? r.unidad[0] : r.unidad;
      const usr = Array.isArray(r.usuario) ? r.usuario[0] : r.usuario;
      return {
        unidad_id: r.unidad_id,
        unidad_codigo: u?.codigo ?? `#${r.unidad_id}`,
        unidad_tipo: u?.tipo ?? '',
        unidad_estado: u?.estado ?? 'DISPONIBLE',
        activo: Boolean(r.activo),
        fuente: r.fuente === 'TRACCAR' ? 'TRACCAR' : 'PWA',
        latitud: Number(r.latitud),
        longitud: Number(r.longitud),
        velocidad_kmh: r.velocidad_kmh !== null ? Number(r.velocidad_kmh) : null,
        rumbo: r.rumbo !== null ? Number(r.rumbo) : null,
        precision_m: r.precision_m !== null ? Number(r.precision_m) : null,
        bateria_pct: r.bateria_pct !== null ? Number(r.bateria_pct) : null,
        reportado_por_username: usr?.username ?? (r.fuente === 'TRACCAR' ? 'Traccar Client' : 'cabina'),
        actualizado_en: r.actualizado_en,
      };
    });

    return NextResponse.json({
      emergencias,
      hidrantes: hidrantes ?? [],
      ubicacionesUnidades,
    });
  } catch (error) {
    return jsonError(error);
  }
}

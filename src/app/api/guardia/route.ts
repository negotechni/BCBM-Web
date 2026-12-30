import { NextResponse } from 'next/server';
import type { AsistenciaRow, EstadoAsistencia, EstadoBombero } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { HttpError, jsonError } from '@/lib/supabase/errors';

export async function GET() {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);

    const [{ data: turnoRow, error: tErr }, { data: bomberos, error: bErr }, { data: historial, error: hErr }] =
      await Promise.all([
        supabase
          .from('turno_guardia')
          .select(
            'id, fecha, escuadra, activo, iniciado_en, cerrado_en, observaciones, iniciado:iniciado_por(username)',
          )
          .eq('activo', true)
          .maybeSingle(),
        supabase
          .from('bombero')
          .select('id, numero_carnet, nombre, apellido, rango, compania, escuadra, estado')
          .neq('estado', 'DE_BAJA')
          .order('escuadra', { ascending: true, nullsFirst: false })
          .order('apellido')
          .order('nombre'),
        supabase
          .from('turno_guardia')
          .select(
            'id, fecha, escuadra, activo, iniciado_en, cerrado_en, observaciones, iniciado:iniciado_por(username)',
          )
          .order('iniciado_en', { ascending: false })
          .limit(12),
      ]);

    if (tErr) throw tErr;
    if (bErr) throw bErr;
    if (hErr) throw hErr;

    let asistencia: AsistenciaRow[] = [];
    let presentesIds: number[] = [];

    if (turnoRow) {
      const { data: rows, error: aErr } = await supabase
        .from('turno_asistencia')
        .select('bombero_id, estado, observacion, actualizado_en')
        .eq('turno_id', turnoRow.id);
      if (aErr) throw aErr;

      const mapa = new Map<
        number,
        { estado: EstadoAsistencia; observacion: string | null; actualizado_en: string | null }
      >();
      for (const r of rows ?? []) {
        mapa.set(r.bombero_id, {
          estado: r.estado as EstadoAsistencia,
          observacion: r.observacion,
          actualizado_en: r.actualizado_en,
        });
      }

      asistencia = (bomberos ?? []).map((b) => {
        const reg = mapa.get(b.id);
        const estadoAsist: EstadoAsistencia =
          reg?.estado ?? (b.escuadra === turnoRow.escuadra ? 'PRESENTE' : 'FRANCO');
        return {
          bombero_id: b.id,
          numero_carnet: b.numero_carnet,
          nombre: b.nombre,
          apellido: b.apellido,
          rango: b.rango,
          compania: b.compania,
          escuadra: b.escuadra as 'A' | 'B' | null,
          estado_operativo: b.estado as EstadoBombero,
          estado_asistencia: estadoAsist,
          observacion: reg?.observacion ?? null,
          actualizado_en: reg?.actualizado_en ?? null,
        };
      });
      presentesIds = asistencia.filter((a) => a.estado_asistencia === 'PRESENTE').map((a) => a.bombero_id);
    }

    const mapTurno = (t: NonNullable<typeof historial>[number]) => {
      const ini = Array.isArray(t.iniciado) ? t.iniciado[0] : t.iniciado;
      return {
        id: t.id,
        fecha: t.fecha,
        escuadra: t.escuadra as 'A' | 'B',
        activo: t.activo,
        iniciado_en: t.iniciado_en,
        cerrado_en: t.cerrado_en,
        observaciones: t.observaciones,
        iniciado_por_username: ini?.username ?? null,
      };
    };

    return NextResponse.json({
      turnoActivo: turnoRow ? { ...mapTurno(turnoRow), presentesIds } : null,
      asistencia,
      historial: (historial ?? []).map(mapTurno),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await exigirSesion(['ADMIN', 'DESPACHADOR']);
    const body = (await request.json()) as {
      accion?: 'iniciar' | 'asistencia' | 'cerrar';
      escuadra?: string;
      fecha?: string | null;
      observaciones?: string | null;
      turno_id?: number;
      bombero_id?: number;
      estado?: string;
      observacion?: string | null;
    };

    if (body.accion === 'iniciar') {
      const { data, error } = await supabase.rpc('rpc_iniciar_turno', {
        p_escuadra: body.escuadra ?? '',
        p_fecha: body.fecha || null,
        p_observaciones: body.observaciones ?? null,
      });
      if (error) throw error;
      return NextResponse.json({
        id: data,
        mensaje: `Guardia de Escuadra ${String(body.escuadra ?? '').toUpperCase()} iniciada con pase de lista listo.`,
      });
    }

    if (body.accion === 'asistencia') {
      const { error } = await supabase.rpc('rpc_actualizar_asistencia', {
        p_turno_id: body.turno_id,
        p_bombero_id: body.bombero_id,
        p_estado: body.estado ?? '',
        p_observacion: body.observacion ?? null,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true, mensaje: 'Asistencia actualizada.' });
    }

    if (body.accion === 'cerrar') {
      const { error } = await supabase.rpc('rpc_cerrar_turno', {
        p_turno_id: body.turno_id,
        p_observaciones: body.observaciones ?? null,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true, mensaje: 'Turno de guardia cerrado correctamente.' });
    }

    throw new HttpError(400, 'Acción de guardia no reconocida.');
  } catch (error) {
    return jsonError(error);
  }
}

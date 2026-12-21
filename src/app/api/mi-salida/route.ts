import { NextResponse } from 'next/server';
import type { EmergenciaRow, SalidaView } from '@/lib/domain/types';
import { exigirSesion } from '@/lib/supabase/auth';
import { jsonError } from '@/lib/supabase/errors';

function primero<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function esAmbulancia(codigo: string, tipo: string): boolean {
  const c = codigo.trim().toUpperCase();
  return c === 'M-18' || c === 'M-19' || c === 'M-20' || tipo.toLowerCase().includes('ambulancia');
}

export async function GET() {
  try {
    const { sesion, supabase } = await exigirSesion();
    const esCabina = sesion.rol === 'ADMIN' || sesion.rol === 'DESPACHADOR';

    // Consultar salidas visibles para el usuario (RLS ya acota por bombero_id en JEFE_UNIDAD/BOMBERO)
    const { data: rawSalidas, error: sErr } = await supabase
      .from('salida_unidad')
      .select(
        `id, emergencia_id, otro_servicio_id, unidad_id, registrado_por, salida, llegada, retorno,
         operador_id, jefe_id,
         unidad:unidad_id(id, codigo, tipo, estado),
         operador:operador_id(id, nombre, apellido),
         jefe:jefe_id(id, nombre, apellido),
         otro_servicio:otro_servicio_id(id, escuadra_departamento, tipo, detalle),
         salida_participante(bombero:bombero_id(id, nombre, apellido))`,
      )
      .order('salida', { ascending: false })
      .order('id', { ascending: false })
      .limit(40);

    if (sErr) throw sErr;

    const todas = rawSalidas ?? [];

    // Si es personal de campo o cabina con bomberoId, priorizar sus propias salidas;
    // si es cabina sin salidas propias, mostrar salidas activas de la estación para supervisión/pruebas.
    const misPropias = sesion.bomberoId
      ? todas.filter((s) => {
          const partIds = (s.salida_participante ?? [])
            .map((sp) => primero(sp.bombero)?.id)
            .filter((x): x is number => typeof x === 'number');
          return (
            s.jefe_id === sesion.bomberoId ||
            s.operador_id === sesion.bomberoId ||
            partIds.includes(sesion.bomberoId!)
          );
        })
      : [];

    const candidatasBase =
      misPropias.length > 0 ? misPropias : esCabina ? todas.filter((s) => !s.retorno) : [];

    // Cargar emergencias asociadas para filtrar actas aún abiertas (aunque la unidad recién haya retornado)
    const emIds = Array.from(
      new Set(
        candidatasBase
          .map((s) => s.emergencia_id)
          .filter((x): x is number => typeof x === 'number' && x > 0),
      ),
    );

    const emergenciasMap = new Map<number, EmergenciaRow>();
    if (emIds.length > 0) {
      const { data: emRows, error: eErr } = await supabase
        .from('emergencia')
        .select(
          `id, version, tipo_id, direccion, descripcion, prioridad, estado,
           estado_operativo, estado_operativo_nota, estado_operativo_actualizado_en,
           fecha_hora, fecha_cierre, registrado_por, numero_acta, escuadra, solicitante,
           telefono, descripcion_final, resultado, latitud, longitud,
           afectado_nombre, afectado_cedula, hospital_codigo, hospital_detalle,
           causa_probable, danos_estimados, instituciones_apoyo, jefe_turno_nombre,
           acta_formato, acta_datos,
           tipo:tipo_id(nombre),
           usuario:registrado_por(username)`,
        )
        .in('id', emIds);
      if (eErr) throw eErr;

      for (const r of emRows ?? []) {
        const t = primero(r.tipo);
        const u = primero(r.usuario);
        emergenciasMap.set(r.id, {
          ...r,
          tipo_nombre: t?.nombre ?? null,
          registrado_por_username: u?.username ?? null,
          salidas: [],
        } as EmergenciaRow);
      }
    }

    // Quedarnos con salidas activas (sin retorno) O salidas de emergencia cuya acta siga abierta
    const activas = candidatasBase.filter((s) => {
      if (!s.retorno) return true;
      if (s.emergencia_id) {
        const em = emergenciasMap.get(s.emergencia_id);
        return Boolean(em && em.estado !== 'CERRADA');
      }
      return false;
    });

    const salidasEnriquecidas = activas.map((r) => {
      const u = primero(r.unidad);
      const op = primero(r.operador);
      const jf = primero(r.jefe);
      const os = primero(r.otro_servicio);
      const em = r.emergencia_id ? (emergenciasMap.get(r.emergencia_id) ?? null) : null;

      const participantes = (r.salida_participante ?? [])
        .map((sp) => primero(sp.bombero))
        .filter((b): b is { id: number; nombre: string; apellido: string } => Boolean(b))
        .sort((a, b) => a.id - b.id)
        .map((b) => ({ id: b.id, nombre: `${b.nombre} ${b.apellido}` }));

      const unidadCodigo = u?.codigo ?? `#${r.unidad_id}`;
      const unidadTipo = u?.tipo ?? 'Unidad operativa';
      const amb = esAmbulancia(unidadCodigo, unidadTipo);
      const esJefeEnSalida = Boolean(sesion.bomberoId && r.jefe_id === sesion.bomberoId);
      const esOperadorEnSalida = Boolean(sesion.bomberoId && r.operador_id === sesion.bomberoId);
      const esEmergencia = Boolean(em);
      const actaAbierta = Boolean(em && em.estado !== 'CERRADA');

      const tieneAutoridadCampo =
        esCabina ||
        (actaAbierta && (esJefeEnSalida || sesion.rol === 'JEFE_UNIDAD' || amb));

      const rolEnSalida = esJefeEnSalida
        ? 'Jefe de unidad en escena'
        : sesion.rol === 'JEFE_UNIDAD'
          ? 'Jefe de unidad'
          : amb
            ? esOperadorEnSalida
              ? 'Operador · Ambulancia'
              : 'Personal de Ambulancia'
            : esOperadorEnSalida
              ? 'Operador de unidad'
              : esCabina
                ? 'Supervisión de Cabina'
                : 'Tripulación';

      const salidaView: SalidaView = {
        id: r.id,
        emergencia_id: r.emergencia_id,
        otro_servicio_id: r.otro_servicio_id,
        unidad_id: r.unidad_id,
        unidad_codigo: unidadCodigo,
        operador: op ? { id: op.id, nombre: `${op.nombre} ${op.apellido}` } : { id: 0, nombre: '—' },
        jefe: jf ? { id: jf.id, nombre: `${jf.nombre} ${jf.apellido}` } : null,
        participantes,
        registrado_por: r.registrado_por,
        salida: r.salida,
        llegada: r.llegada,
        retorno: r.retorno,
        escuadra_departamento: os ? os.escuadra_departamento : (em?.escuadra ?? null),
        tipo_servicio: os ? os.tipo : null,
        detalle: os ? os.detalle : (em?.direccion ?? null),
        numero_acta: em ? em.numero_acta : null,
        emergencia_estado: em?.estado ?? null,
        emergencia_estado_operativo: em?.estado_operativo ?? null,
        emergencia_estado_operativo_nota: em?.estado_operativo_nota ?? null,
        emergencia_estado_operativo_actualizado_en: em?.estado_operativo_actualizado_en ?? null,
        emergencia_tipo_nombre: em?.tipo_nombre ?? null,
      };

      const emergenciaConSalida: EmergenciaRow | null = em
        ? { ...em, salidas: [salidaView] }
        : null;

      return {
        salida: salidaView,
        unidadTipo,
        esAmbulancia: amb,
        esEmergencia,
        rolEnSalida,
        permisos: {
          puedeMarcarLlegada: Boolean(
            esEmergencia && !r.llegada && !r.retorno && tieneAutoridadCampo,
          ),
          puedeEditarEstadoYActa: Boolean(esEmergencia && tieneAutoridadCampo),
          puedeSubirEvidencia: Boolean(esEmergencia && (esCabina || actaAbierta)),
        },
        emergencia: emergenciaConSalida,
      };
    });

    return NextResponse.json({
      sesion: {
        username: sesion.username,
        rol: sesion.rol,
        bomberoId: sesion.bomberoId,
      },
      modoSupervisionCabina: misPropias.length === 0 && esCabina,
      salidas: salidasEnriquecidas,
    });
  } catch (error) {
    return jsonError(error);
  }
}

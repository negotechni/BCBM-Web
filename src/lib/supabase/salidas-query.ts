import type { SupabaseClient } from '@supabase/supabase-js';
import type { SalidaView } from '@/lib/domain/types';

interface RawSalidaRow {
  id: number;
  emergencia_id: number | null;
  otro_servicio_id: number | null;
  unidad_id: number;
  registrado_por: number;
  salida: string;
  llegada: string | null;
  retorno: string | null;
  unidad: { codigo: string } | { codigo: string }[] | null;
  operador: { id: number; nombre: string; apellido: string } | { id: number; nombre: string; apellido: string }[] | null;
  jefe: { id: number; nombre: string; apellido: string } | { id: number; nombre: string; apellido: string }[] | null;
  emergencia:
    | {
        numero_acta: string | null;
        escuadra: string | null;
        direccion: string | null;
        estado: string | null;
        estado_operativo: string | null;
        estado_operativo_nota: string | null;
        estado_operativo_actualizado_en: string | null;
        tipo: { nombre: string } | { nombre: string }[] | null;
      }
    | {
        numero_acta: string | null;
        escuadra: string | null;
        direccion: string | null;
        estado: string | null;
        estado_operativo: string | null;
        estado_operativo_nota: string | null;
        estado_operativo_actualizado_en: string | null;
        tipo: { nombre: string } | { nombre: string }[] | null;
      }[]
    | null;
  otro_servicio: { escuadra_departamento: string; tipo: string; detalle: string } | { escuadra_departamento: string; tipo: string; detalle: string }[] | null;
  salida_participante: { bombero: { id: number; nombre: string; apellido: string } | { id: number; nombre: string; apellido: string }[] | null }[] | null;
}

function primero<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export function mapearSalidas(rows: RawSalidaRow[]): SalidaView[] {
  return rows.map((r) => {
    const u = primero(r.unidad);
    const op = primero(r.operador);
    const jf = primero(r.jefe);
    const em = primero(r.emergencia);
    const os = primero(r.otro_servicio);

    const participantes = (r.salida_participante ?? [])
      .map((sp) => primero(sp.bombero))
      .filter((b): b is { id: number; nombre: string; apellido: string } => Boolean(b))
      .sort((a, b) => a.id - b.id)
      .map((b) => ({ id: b.id, nombre: `${b.nombre} ${b.apellido}` }));

    const emTipo = em ? primero(em.tipo) : null;

    return {
      id: r.id,
      emergencia_id: r.emergencia_id,
      otro_servicio_id: r.otro_servicio_id,
      unidad_id: r.unidad_id,
      unidad_codigo: u?.codigo ?? `#${r.unidad_id}`,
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
      emergencia_estado: (em?.estado as SalidaView['emergencia_estado']) ?? null,
      emergencia_estado_operativo:
        (em?.estado_operativo as SalidaView['emergencia_estado_operativo']) ?? null,
      emergencia_estado_operativo_nota: em?.estado_operativo_nota ?? null,
      emergencia_estado_operativo_actualizado_en: em?.estado_operativo_actualizado_en ?? null,
      emergencia_tipo_nombre: emTipo?.nombre ?? null,
    };
  });
}

export async function consultarSalidas(
  supabase: SupabaseClient,
  opts: {
    emergenciaIds?: number[];
    otros?: boolean;
    activas?: boolean;
    desde?: string;
    hasta?: string;
  },
): Promise<SalidaView[]> {
  let query = supabase
    .from('salida_unidad')
    .select(
      `id, emergencia_id, otro_servicio_id, unidad_id, registrado_por, salida, llegada, retorno,
       unidad:unidad_id(codigo),
       operador:operador_id(id, nombre, apellido),
       jefe:jefe_id(id, nombre, apellido),
       emergencia:emergencia_id(numero_acta, escuadra, direccion, estado, estado_operativo, estado_operativo_nota, estado_operativo_actualizado_en, tipo:tipo_id(nombre)),
       otro_servicio:otro_servicio_id(escuadra_departamento, tipo, detalle),
       salida_participante(bombero:bombero_id(id, nombre, apellido))`,
    )
    .order('salida', { ascending: false })
    .order('id', { ascending: false });

  if (opts.emergenciaIds) {
    if (opts.emergenciaIds.length === 0) return [];
    query = query.in('emergencia_id', opts.emergenciaIds);
  } else {
    if (opts.otros) {
      query = query.not('otro_servicio_id', 'is', null);
    } else {
      query = query.not('emergencia_id', 'is', null);
    }
    if (opts.activas) {
      query = query.is('retorno', null);
    } else if (opts.desde && opts.hasta) {
      query = query.gte('salida', opts.desde).lt('salida', opts.hasta);
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  return mapearSalidas((data ?? []) as unknown as RawSalidaRow[]);
}

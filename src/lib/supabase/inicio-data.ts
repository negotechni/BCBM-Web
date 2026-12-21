import type { SupabaseClient } from '@supabase/supabase-js';
import { hoyManagua } from '@/lib/domain/datetime';
import type { EstadoUnidad, InicioResumen, SesionActiva } from '@/lib/domain/types';
import { consultarSalidas } from '@/lib/supabase/salidas-query';

/**
 * Carga el resumen base de `rpc_inicio_resumen` y, para perfiles de cabina
 * (ADMIN / DESPACHADOR), lo enriquece en paralelo con información operativa
 * en vivo: salidas activas con cronómetro, estado visual de toda la flota,
 * guardia activa, últimas novedades de cabina y conteo de hidrantes.
 */
export async function obtenerResumenInicioEnriquecido(
  supabase: SupabaseClient,
  sesion: SesionActiva | null,
): Promise<InicioResumen> {
  const { data: baseData, error: baseError } = await supabase.rpc('rpc_inicio_resumen');
  if (baseError) throw baseError;

  const base: InicioResumen = (baseData as InicioResumen) ?? {
    institucional: sesion?.rol === 'ADMIN' || sesion?.rol === 'DESPACHADOR',
    username: sesion?.username ?? 'usuario',
    rol: sesion?.rol ?? 'BOMBERO',
    fechaCorte: hoyManagua(),
  };

  if (!base.institucional) {
    return base;
  }

  const [
    salidasEmerg,
    salidasOtros,
    unidadesRes,
    turnoRes,
    novedadesRes,
    hidrantesRes,
  ] = await Promise.all([
    consultarSalidas(supabase, { otros: false, activas: true }).catch(() => []),
    consultarSalidas(supabase, { otros: true, activas: true }).catch(() => []),
    supabase.from('unidad').select('id, codigo, tipo, estado').order('codigo'),
    supabase
      .from('turno_guardia')
      .select('id, fecha, escuadra, iniciado_en')
      .eq('activo', true)
      .maybeSingle(),
    supabase
      .from('libro_novedad')
      .select('id, fecha_hora, categoria, resumen, detalle, usuario:registrado_por(username)')
      .order('fecha_hora', { ascending: false })
      .order('id', { ascending: false })
      .limit(5),
    supabase.from('hidrante').select('estado'),
  ]);

  let turnoActivo: InicioResumen['turnoActivo'] = null;
  if (turnoRes.data) {
    const { count } = await supabase
      .from('turno_asistencia')
      .select('id', { count: 'exact', head: true })
      .eq('turno_id', turnoRes.data.id)
      .eq('estado', 'PRESENTE');
    turnoActivo = {
      id: turnoRes.data.id,
      fecha: turnoRes.data.fecha,
      escuadra: turnoRes.data.escuadra as 'A' | 'B',
      iniciado_en: turnoRes.data.iniciado_en,
      presentesCount: count ?? 0,
    };
  }

  const salidasActivas = [
    ...salidasEmerg.map((s) => ({ ...s, esOtroServicio: false })),
    ...salidasOtros.map((s) => ({ ...s, esOtroServicio: true })),
  ].sort((a, b) => (b.salida || '').localeCompare(a.salida || ''));

  const flota = (unidadesRes.data ?? []).map((u) => ({
    id: u.id as number,
    codigo: u.codigo as string,
    tipo: (u.tipo as string) || 'Unidad operativa',
    estado: u.estado as EstadoUnidad,
  }));

  const novedadesRecientes = (novedadesRes.data ?? []).map((n) => {
    const usr = Array.isArray(n.usuario) ? n.usuario[0] : n.usuario;
    return {
      id: n.id as number,
      fecha_hora: n.fecha_hora as string,
      categoria: (n.categoria as string) || 'GENERAL',
      contenido: (n.resumen as string) || (n.detalle as string) || '',
      autor_username: (usr?.username as string) || 'cabina',
    };
  });

  const hidrantesRows = hidrantesRes.data ?? [];
  const hidrantesTotal = hidrantesRows.length;
  const hidrantesOperativos = hidrantesRows.filter((h) => h.estado === 'OPERATIVO').length;

  return {
    ...base,
    turnoActivo,
    salidasActivas,
    flota,
    novedadesRecientes,
    otrosServiciosActivos: salidasOtros.length,
    hidrantesTotal,
    hidrantesOperativos,
  };
}

import { InicioView } from '@/components/modules/InicioView';
import { hoyManagua } from '@/lib/domain/datetime';
import type { InicioResumen } from '@/lib/domain/types';
import { obtenerSesionActiva } from '@/lib/supabase/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function InicioPage() {
  const sesion = await obtenerSesionActiva();
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.rpc('rpc_inicio_resumen');

  const inicial: InicioResumen = (data as InicioResumen) ?? {
    institucional: sesion?.rol !== 'BOMBERO',
    username: sesion?.username ?? 'usuario',
    rol: sesion?.rol ?? 'BOMBERO',
    fechaCorte: hoyManagua(),
  };

  return <InicioView inicial={inicial} />;
}

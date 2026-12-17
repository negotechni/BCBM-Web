import { InicioView } from '@/components/modules/InicioView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';
import { obtenerResumenInicioEnriquecido } from '@/lib/supabase/inicio-data';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function InicioPage() {
  const sesion = await obtenerSesionActiva();
  const supabase = await createServerSupabaseClient();
  const inicial = await obtenerResumenInicioEnriquecido(supabase, sesion);

  return <InicioView inicial={inicial} />;
}

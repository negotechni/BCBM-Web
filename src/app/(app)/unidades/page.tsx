import { redirect } from 'next/navigation';
import { UnidadesView } from '@/components/modules/UnidadesView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function UnidadesPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  return <UnidadesView />;
}

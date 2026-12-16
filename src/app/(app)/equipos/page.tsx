import { redirect } from 'next/navigation';
import { EquiposView } from '@/components/modules/EquiposView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function EquiposPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  return <EquiposView />;
}

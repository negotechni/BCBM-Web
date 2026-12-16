import { redirect } from 'next/navigation';
import { PersonalView } from '@/components/modules/PersonalView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function PersonalPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  return <PersonalView />;
}

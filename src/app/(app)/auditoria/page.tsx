import { redirect } from 'next/navigation';
import { AuditoriaView } from '@/components/modules/AuditoriaView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function AuditoriaPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN') redirect('/');
  return <AuditoriaView />;
}

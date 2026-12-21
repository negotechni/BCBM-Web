import { redirect } from 'next/navigation';
import { GuardiaView } from '@/components/modules/GuardiaView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function GuardiaPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'DESPACHADOR') redirect('/');
  return <GuardiaView />;
}

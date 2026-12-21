import { redirect } from 'next/navigation';
import { PantallaEstacionView } from '@/components/modules/PantallaEstacionView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function PantallaPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'DESPACHADOR') redirect('/');
  return <PantallaEstacionView />;
}

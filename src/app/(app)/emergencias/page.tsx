import { redirect } from 'next/navigation';
import { EmergenciasView } from '@/components/modules/EmergenciasView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function EmergenciasPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'DESPACHADOR') redirect('/');
  return <EmergenciasView />;
}

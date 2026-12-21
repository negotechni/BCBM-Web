import { redirect } from 'next/navigation';
import { ReportesView } from '@/components/modules/ReportesView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function ReportesPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'DESPACHADOR') redirect('/');
  return <ReportesView />;
}

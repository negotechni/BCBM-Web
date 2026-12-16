import { redirect } from 'next/navigation';
import { MantenimientoView } from '@/components/modules/MantenimientoView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function MantenimientoPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  return <MantenimientoView />;
}

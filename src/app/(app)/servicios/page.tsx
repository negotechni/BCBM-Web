import { redirect } from 'next/navigation';
import { DespachoView } from '@/components/modules/DespachoView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function OtrosServiciosPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'DESPACHADOR') redirect('/');
  return <DespachoView otros={true} />;
}

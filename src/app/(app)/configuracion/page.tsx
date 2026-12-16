import { redirect } from 'next/navigation';
import { ConfiguracionView } from '@/components/modules/ConfiguracionView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function ConfiguracionPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN') redirect('/');
  return <ConfiguracionView />;
}

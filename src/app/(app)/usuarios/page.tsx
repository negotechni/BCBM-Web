import { redirect } from 'next/navigation';
import { UsuariosView } from '@/components/modules/UsuariosView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function UsuariosPage() {
  const sesion = await obtenerSesionActiva();
  if (!sesion) redirect('/login');
  if (sesion.rol !== 'ADMIN') redirect('/');
  return <UsuariosView />;
}

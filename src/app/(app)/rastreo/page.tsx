import { RastreoGpsView } from '@/components/modules/RastreoGpsView';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function RastreoPage() {
  const sesion = await obtenerSesionActiva();
  return <RastreoGpsView rol={sesion?.rol ?? 'BOMBERO'} />;
}

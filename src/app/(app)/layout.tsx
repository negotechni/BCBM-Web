import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { GpsTransmisorProvider } from '@/lib/gps/GpsTransmisorContext';
import { fechaLargaManagua } from '@/lib/domain/datetime';
import { obtenerSesionActiva } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sesion = await obtenerSesionActiva();
  if (!sesion) {
    redirect('/login');
  }

  return (
    <GpsTransmisorProvider>
      <AppShell sesion={sesion} fechaLarga={fechaLargaManagua()}>
        {children}
      </AppShell>
    </GpsTransmisorProvider>
  );
}

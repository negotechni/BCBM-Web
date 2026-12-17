import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#651a21',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'BCBM Systems · Benemérito Cuerpo de Bomberos de Managua',
  description:
    'Sistema integral de gestión operativa, emergencias, despacho, flota, personal, inventario, mantenimiento y reportes del Benemérito Cuerpo de Bomberos de Managua.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/images/logo-bcbm.png',
    apple: '/images/logo-bcbm.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'BCBM Cabina',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-NI">
      <body className="min-h-[100dvh] antialiased">{children}</body>
    </html>
  );
}

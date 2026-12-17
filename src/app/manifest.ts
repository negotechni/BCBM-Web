import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BCBM Systems — Cabina de Despacho',
    short_name: 'BCBM Cabina',
    description:
      'Sistema operativo de cabina, despacho de emergencias, flota y reportes del Benemérito Cuerpo de Bomberos de Managua.',
    start_url: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#651a21',
    theme_color: '#651a21',
    lang: 'es-NI',
    icons: [
      {
        src: '/images/logo-bcbm.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/images/logo-bcbm.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}

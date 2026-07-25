import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Bruna Cruz — Painel da Cozinha',
    short_name: 'Bruna Cruz',
    description: 'Sistema de Gestão de Pedidos e Entregas - Panificadora e Confeitaria',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#db2777', // Rosa da marca
    icons: [
      {
        src: '/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
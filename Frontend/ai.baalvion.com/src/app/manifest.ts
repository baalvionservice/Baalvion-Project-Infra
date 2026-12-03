import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Baalvion AI', short_name: 'Baalvion AI', start_url: '/create', display: 'standalone', background_color: '#0d0e12', theme_color: '#0d0e12', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}

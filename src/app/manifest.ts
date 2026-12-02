import type { MetadataRoute } from 'next';
import { TENANT } from '@/lib/tenant';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: TENANT.siteName,
    short_name: TENANT.shortName,
    description:
      TENANT.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#c11f1f',
    icons: [
      { src: '/mark.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}

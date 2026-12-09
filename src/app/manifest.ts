import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Radha Krishna HMS',
    short_name: 'RK HMS',
    description: 'Radha Krishna Hospital Management System · Doctor Portal · Made by opti-x.in',
    start_url: '/',
    display: 'standalone',
    background_color: '#EDEDEA',
    theme_color: '#12301A',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Doctor Queue',
        short_name: 'Doctor',
        url: '/doctor',
        icons: [{ src: '/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Prescription Pad',
        short_name: 'Prescribe',
        url: '/doctor/prescribe',
        icons: [{ src: '/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}

import type { MetadataRoute } from 'next';

/** Installed from the browser, MeetSphere opens on its own, in black, with the mark's bar and point. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MeetSphere',
    short_name: 'MeetSphere',
    description: 'Video meetings that open with your camera.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

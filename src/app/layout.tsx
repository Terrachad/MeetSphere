import type { Metadata, Viewport } from 'next';
import { Archivo, Roboto_Flex } from 'next/font/google';
import type { ReactNode } from 'react';
import { OfflinePage } from '@/components/OfflinePage';
import { Wordmark } from '@/components/Wordmark';
import { CallProvider } from '@/features/call/CallProvider';
import { readFocus } from '@/server/focus';
import { getViewer } from '@/server/session';
import './globals.css';

// Archivo has no Cyrillic. Roboto Flex fills it in and has the same width axis, so 125% wide headings stay wide.
// Next's metric-matched stand-in for Archivo is built from a system font that covers every script,
// so with it in place Cyrillic would never reach Roboto Flex.
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo', adjustFontFallback: false });
const cyrillic = Roboto_Flex({ subsets: ['cyrillic', 'cyrillic-ext'], axes: ['wdth'], variable: '--font-cyrillic' });

export const metadata: Metadata = {
  // Where a pasted link's preview finds its picture.
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3100'),
  title: 'MeetSphere',
  description: 'Video meetings that open with your camera.',
  openGraph: { siteName: 'MeetSphere', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'dark',
  // Every screen is laid out to the window's height. On a phone the keyboard shrinks that height,
  // so buttons at the bottom move up above it instead of hiding underneath.
  interactiveWidget: 'resizes-content',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [viewer, focus] = await Promise.all([getViewer(), readFocus()]);
  return (
    <html lang="en" className={`${archivo.variable} ${cyrillic.variable}`} data-focus={focus ? 'on' : 'off'}>
      <body>
        <CallProvider viewer={viewer}>
          <Wordmark />
          {children}
          <OfflinePage />
        </CallProvider>
      </body>
    </html>
  );
}

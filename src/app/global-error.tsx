'use client';

import './globals.css';

/**
 * The last resort, when even the page around everything failed: no wordmark or fonts to lean on, so it is
 * drawn here in plain words, still in the product's black and its type's weight.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main style={{ padding: 'var(--page-top) var(--edge) var(--page-bottom)' }}>
          <h1 style={{ margin: 0, fontSize: 'clamp(40px, 6vw, 96px)', fontWeight: 800, fontStretch: '125%', lineHeight: 0.9, textTransform: 'uppercase' }}>
            Something broke
          </h1>
          <p style={{ margin: 'var(--sub-gap) 0 0', fontSize: 'var(--sub-text)', color: 'var(--dim)' }}>
            MeetSphere couldn’t start. Trying again usually works.
          </p>
          <p style={{ margin: 'var(--section-gap) 0 0', display: 'flex', gap: 'var(--gap-8)' }}>
            <button type="button" onClick={reset} style={{ fontSize: 14, borderBottom: '1px solid var(--faint)' }}>
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the app around links is what failed */}
            <a href="/" style={{ fontSize: 14, color: 'inherit', textDecoration: 'none', borderBottom: '1px solid var(--faint)' }}>
              Back to start
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}

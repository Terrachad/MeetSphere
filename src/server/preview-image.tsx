import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { WORDMARK } from '@/components/wordmark-geometry';

export const PREVIEW_SIZE = { width: 1200, height: 630 };

const FG = '#f2f1ee';
const DIM = 'rgba(242, 241, 238, 0.56)';
const BAR = 'rgba(242, 241, 238, 0.2)';
const POINT = '#3372ff';

/**
 * A title is set in capitals, so a font is asked for these letters only: the same request for every title,
 * so a meeting's title never leaves the server. Latin with its accented capitals, Cyrillic, figures and the
 * marks titles use. A letter outside them falls back to the renderer's own font.
 */
const TITLE_LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?&\'’"“”()-–—/+#@%' +
  'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞŸĀĂĄĆČĎĐĒĘĚĞĪĮİŁĹĽŃŇŐŒŔŘŚŞŠŢŤŪŮŰŲŹŻŽ' +
  'АБВГҐДЕЄЁЖЗИІЇЙКЛМНОПРСТУЎФХЦЧШЩЪЫЬЭЮЯ';

/**
 * A font cut to the letters it has to draw, from Google Fonts as the page loads it. A plain request gets
 * TrueType back, which is what the image renderer reads. Google serves only some single widths of a font,
 * so each of `axes` is tried in turn, nearest first.
 */
async function font(family: string, axes: string[], text: string): Promise<ArrayBuffer | null> {
  for (const axis of axes) {
    try {
      const url = `https://fonts.googleapis.com/css2?family=${family}:${axis}&text=${encodeURIComponent(text)}`;
      const css = await (await fetch(url, { cache: 'force-cache' })).text();
      const file = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
      if (file) return await (await fetch(file, { cache: 'force-cache' })).arrayBuffer();
    } catch {
      // The next width, or the renderer's own font.
    }
  }
  return null;
}

const WIDE_BOLD = ['wdth,wght@125,800', 'wdth,wght@120,800', 'wdth,wght@130,800', 'wght@800'];



/**
 * What a link shows where it is pasted: Home's page in miniature, the wordmark at its corner and the title set
 * as Home's is, two lines of wide capitals beside the bar, with the line under it.
 */
export async function previewImage(lines: [string, string], sub: string): Promise<ImageResponse> {
  const [display, cyrillic, text, mark] = await Promise.all([
    font('Archivo', WIDE_BOLD, TITLE_LETTERS),
    // The page's Cyrillic, Roboto Flex, comes from Google only at its default width and weight as a file this
    // renderer reads, so the picture sets Cyrillic in Roboto Black: the same family, bold, if narrower.
    font('Roboto', ['wght@900'], TITLE_LETTERS),
    font('Archivo', ['wght@400'], sub),
    readFile(join(process.cwd(), 'public/brand/wordmark.png')),
  ]);
  const fonts = [
    display && { name: 'Display', data: display, weight: 800 as const },
    // Archivo has no Cyrillic; the title names this one second, for the letters Archivo lacks.
    cyrillic && { name: 'Cyrillic', data: cyrillic, weight: 800 as const },
    text && { name: 'Text', data: text, weight: 400 as const },
  ].filter((entry) => entry !== null);
  const longest = Math.max(lines[0].length, lines[1].length);
  // As large as Home's title, smaller only so the longer line still fits beside the bar.
  const size = Math.min(132, Math.floor(1050 / (longest * 0.9 + 0.72)));
  const markHeight = 64;
  const scale = markHeight / WORDMARK.height;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#000', padding: '56px 72px' }}>
        <div style={{ display: 'flex', position: 'relative', width: WORDMARK.width * scale, height: markHeight }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, never shown on a page */}
          <img src={`data:image/png;base64,${mark.toString('base64')}`} width={WORDMARK.width * scale} height={markHeight} alt="" />
          <div
            style={{
              position: 'absolute',
              left: (WORDMARK.point.x - WORDMARK.point.radius) * scale,
              top: (WORDMARK.point.y - WORDMARK.point.radius) * scale,
              width: WORDMARK.point.radius * 2 * scale,
              height: WORDMARK.point.radius * 2 * scale,
              borderRadius: '50%',
              background: POINT,
            }}
          />
        </div>
        <div style={{ display: 'flex', marginTop: 'auto', gap: size * 0.42 }}>
          <div style={{ width: size * 0.3, borderRadius: size * 0.11, background: BAR }} />
          <div style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Display, Cyrillic', fontWeight: 800, fontSize: size, lineHeight: 0.9, color: FG }}>
            <span>{lines[0].toUpperCase()}</span>
            <span>{lines[1].toUpperCase()}</span>
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: 34, fontFamily: 'Text', fontSize: 30, color: DIM }}>{sub}</div>
      </div>
    ),
    { ...PREVIEW_SIZE, fonts },
  );
}

import { isSurfaceLink } from './BoardPicker';

const XDOCS = 'https://xdocs.vo.digital';

describe('isSurfaceLink', () => {
  it('takes a share link or a surface address from this xDocs', () => {
    expect(isSurfaceLink('https://xdocs.vo.digital/join/AbC123xyz789', XDOCS)).toBe(true);
    expect(isSurfaceLink(' https://xdocs.vo.digital/s/k3J9_q-x ', XDOCS)).toBe(true);
  });

  it('turns away anything else, look-alike addresses included', () => {
    expect(isSurfaceLink('https://xdocs.vo.digital.example/s/abc', XDOCS)).toBe(false);
    expect(isSurfaceLink('https://evil.example/join/AbC123xyz789', XDOCS)).toBe(false);
    expect(isSurfaceLink('https://xdocs.vo.digital/settings', XDOCS)).toBe(false);
    expect(isSurfaceLink('just words', XDOCS)).toBe(false);
  });
});

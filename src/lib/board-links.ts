/** Whether this is a link to a page or board in this xDocs: a share link, or a surface's own address. */
export function isSurfaceLink(text: string, origin: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.origin === origin && /^\/(join|s)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

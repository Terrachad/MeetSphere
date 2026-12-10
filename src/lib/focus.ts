/** The Focus switch: on is black and white, off is colour. Kept in a cookie so the server draws the right one. */
export const FOCUS_COOKIE = 'focus';

export const focusFromCookie = (value: string | undefined) => value !== 'off';

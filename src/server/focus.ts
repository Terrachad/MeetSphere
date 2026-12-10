import 'server-only';
import { cookies } from 'next/headers';
import { FOCUS_COOKIE, focusFromCookie } from '@/lib/focus';

export async function readFocus(): Promise<boolean> {
  return focusFromCookie((await cookies()).get(FOCUS_COOKIE)?.value);
}

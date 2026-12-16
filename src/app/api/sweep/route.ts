import { getDb } from '@/server/db';
import { sweepNowAndThen } from '@/server/guests';

/**
 * The daily job (vercel.json) that deletes what has outlived its use, for days when nobody signs in. It can run
 * at most hourly whoever calls it, and with CRON_SECRET set only the job can.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  await sweepNowAndThen(await getDb());
  return new Response(null, { status: 204 });
}

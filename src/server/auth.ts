import 'server-only';
import { betterAuth } from 'better-auth';
import { anonymous } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import { getDb } from './db';
import { schema } from './db/schema';
import { endBoardsLater } from './board';
import { callsConfigured, endCall } from './calls';
import { handOverGuest, sweepNowAndThen } from './guests';
import { hostedCodes } from './meetings';
import { objectKeysOf } from './recordings';
import { deleteObject, storageConfigured } from './storage';

export function googleSignInEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** The meetings of an account being deleted, between finding them and the account having gone. */
const meetingsOfDeleted = new Map<string, string[]>();

async function createAuth() {
  const db = await getDb();
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3100',
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, minPasswordLength: MIN_PASSWORD_LENGTH, autoSignIn: true },
    // Another app on the same machine, such as xDocs beside it in development, would share cookie names.
    advanced: { cookiePrefix: process.env.AUTH_COOKIE_PREFIX || undefined },
    // Per address, in the database so every server instance shares the count. Better Auth applies it in production.
    rateLimit: {
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-up/email': { window: 60, max: 5 },
        '/sign-in/email': { window: 60, max: 10 },
        // Guests join with just a name, often several from one office behind one address at the start of a call.
        '/sign-in/anonymous': { window: 60, max: 30 },
      },
    },
    // Deleting an account takes its meetings, visits and recordings with it (the database cascades). First, any
    // call running in a meeting it hosts ends for everyone in it, and the recordings' files leave the bucket, so
    // nothing is left running or stored without a row to find it by. Once it has gone, xDocs hears its meetings
    // are gone, and ends the access their calls gave anyone to its boards.
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          const codes = await hostedCodes(db, user.id);
          meetingsOfDeleted.set(user.id, codes);
          if (callsConfigured()) await Promise.all(codes.map((code) => endCall(code).catch(() => undefined)));
          if (storageConfigured()) {
            const keys = await objectKeysOf(db, user.id);
            await Promise.all(keys.map((key) => deleteObject(key).catch(() => undefined)));
          }
        },
        afterDelete: async (user) => {
          endBoardsLater(meetingsOfDeleted.get(user.id) ?? []);
          meetingsOfDeleted.delete(user.id);
        },
      },
    },
    // Each sign-in is a moment to delete what has outlived its use (at most hourly; a daily job does it too).
    databaseHooks: {
      session: { create: { after: async () => void (await sweepNowAndThen(db).catch(() => false)) } },
    },
    // Guests join with just a name. Their account is temporary and is replaced if they sign up later.
    // What the temporary account had (a meeting started while trying MeetSphere, a host's yes) becomes theirs.
    plugins: [
      anonymous({
        emailDomainName: 'guest.meetsphere.invalid',
        onLinkAccount: ({ anonymousUser, newUser }) => handOverGuest(db, anonymousUser.user.id, newUser.user.id),
      }),
    ],
    socialProviders: googleSignInEnabled()
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } }
      : undefined,
  });
}

let instance: ReturnType<typeof createAuth> | null = null;

export function getAuth() {
  instance ??= createAuth().catch((error) => {
    instance = null;
    throw error;
  });
  return instance;
}

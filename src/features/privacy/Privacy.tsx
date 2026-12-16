import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountBand } from '@/components/AccountBand';
import { NameTag } from '@/components/NameTag';
import styles from '@/features/settings/Settings.module.css';
import own from './Privacy.module.css';

/** One kind of thing kept, set as Your account's parts are: its name over a hairline, then what is kept. */
function Kept({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.part} aria-label={title}>
      <h2 className={styles.head}>{title}</h2>
      <p className={`${styles.lede} ${own.text}`}>{children}</p>
    </section>
  );
}

/** What MeetSphere keeps about you, written from what the code stores, on Your account's page. */
export function Privacy({ name }: { name: string | null }) {
  return (
    <>
      <AccountBand name={name} />
      <main className={styles.page}>
        <div className={styles.layout}>
          <div className={styles.lead}>
            <NameTag lines={['What we', 'keep']} size="display" as="h1" />
            <p className={styles.sub}>Only what it takes to let you in and to keep what you ask for. No advertising, no tracking, no analytics.</p>
          </div>

          <div className={styles.parts}>
            <Kept title="Your account">
              Your name, as people see it in calls, your email, and your password in a scrambled form that can’t be
              turned back into it. Delete the account under <Link href="/settings">Your account</Link> and all of it
              goes at once, with your meetings and recordings.
            </Kept>
            <Kept title="Trying it, or joining as a guest">
              The name you give, kept with a temporary account that only lets you in. Make an account or sign in, and
              what it had becomes yours; otherwise, after 30 days it’s deleted, with any meeting it started, once
              nobody is signed in to it.
            </Kept>
            <Kept title="Signing in">
              While you’re signed in: the browser you use and the address it connects from, kept with your sign-in so
              it stays yours. Signing out deletes both at once, and a sign-in left to run out is deleted within two
              days of its end. Sign out everywhere else ends every other one.
            </Kept>
            <Kept title="In your browser">
              A cookie that keeps you signed in, one that remembers Focus on or off, your blur and layout choices in a
              call, and a copy of the page shown when you’re offline. Nothing that follows you to other sites.
            </Kept>
            <Kept title="Your meetings">
              Their titles and times; the meetings you were in, when, and whether a board opened for you there; and
              for a meeting you host, who asked to join, whether you let them in, and anyone you removed. Take a meeting off your list at any time;
              cancelling one deletes it.
            </Kept>
            <Kept title="Recordings">
              A recording you keep online is stored in Cloudflare R2 for 30 days, then deleted; delete it sooner
              from Recordings. Without an account, or when online storage isn’t set up, it’s saved to your own
              computer and MeetSphere keeps nothing.
            </Kept>
            <Kept title="What isn’t kept">
              Your calls: picture and sound go between the people in the call through LiveKit Cloud and are never
              stored by MeetSphere. The chat travels with the call and is gone when it ends.
            </Kept>
            <Kept title="Where it lives">
              The app runs on Vercel in Frankfurt, and accounts and meetings are kept in a Neon database in
              Frankfurt. A board opened in a call belongs to xDocs, whose own page says what it keeps.
            </Kept>
            <Kept title="Limits against abuse">
              To stop floods of sign-ups and sign-ins, MeetSphere counts attempts from each internet address, and
              what each person asks of a call, for a minute or an hour at a time, and deletes every count within
              two days.
            </Kept>
          </div>
        </div>
      </main>
    </>
  );
}

'use client';

import { useEffect, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { NameTag } from '@/components/NameTag';
import type { RemotePerson } from '@/features/call/useCallRoom';
import type { Knock } from '@/server/admission';
import { muteParticipant, turnedAway } from '@/server/meeting-actions';
import shell from './ChatPanel.module.css';
import styles from './PeoplePanel.module.css';

type PeoplePanelProps = {
  you: { name: string; micOn: boolean; handPlace?: number; handRaised: boolean };
  people: RemotePerson[];
  handPlace: (id: string) => number | undefined;
  voiceOf: (id: string) => Ref<HTMLElement>;
  /** The meeting's code when you host it: then each person can be muted or removed from here. */
  hostOf?: string;
  /** Whoever you pinned to the big frame; anyone can be pinned from here, on screen or not. */
  pinned: string | null;
  /** Missing when the layout pins nobody. */
  onPin?: (id: string | null) => void;
  /** For the host: takes someone out of the call, with a way to let them back in. */
  onRemove?: (person: { id: string; name: string }) => void;
  /** For the host: lets someone removed or refused in this call come back. */
  onLetBack?: (person: Knock) => Promise<void>;
  onClose: () => void;
};

/** Everyone in the call, in the chat's place: who is muted, whose hand is up, whose connection is weak. */
export function PeoplePanel({ you, people, handPlace, voiceOf, hostOf, pinned, onPin, onRemove, onLetBack, onClose }: PeoplePanelProps) {
  // Everyone turned away in this call, read again whenever the list of people changes.
  const [away, setAway] = useState<Knock[]>([]);
  const inCall = people.map((person) => person.id).join();
  useEffect(() => {
    if (!hostOf) return;
    let current = true;
    void turnedAway(hostOf)
      .then((list) => current && setAway(list))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [hostOf, inCall]);
  const about = (micOn: boolean, handRaised: boolean, place: number | undefined, weak: boolean) =>
    [
      handRaised && `Hand raised${place ? ` · ${place}` : ''}`,
      !micOn && 'Muted',
      weak && 'Weak connection',
    ].filter(Boolean);

  return createPortal(
    <aside
      className={shell.panel}
      aria-label="People"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className={shell.head}>
        <h2>
          People <span className={styles.count}>{people.length + 1}</span>
        </h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </header>
      <ol className={styles.list}>
        <li className={styles.person}>
          <NameTag name={you.name} size="small" />
          <p className={styles.about}>{['You', ...about(you.micOn, you.handRaised, you.handPlace, false)].join(' · ')}</p>
        </li>
        {people.map((person) => (
          <li key={person.id} className={styles.person} data-person={person.name}>
            <NameTag name={person.name} size="small" voiceRef={voiceOf(person.id)} />
            <p className={styles.about}>
              {about(person.micOn, person.handRaised, handPlace(person.id), person.weak).join(' · ') || ' '}
            </p>
            <span className={styles.actions}>
              {onPin && (
                <button type="button" aria-pressed={pinned === person.id} onClick={() => onPin(pinned === person.id ? null : person.id)}>
                  {pinned === person.id ? 'Unpin' : 'Pin'}
                </button>
              )}
              {hostOf && person.micOn && (
                  <button type="button" onClick={() => void muteParticipant(hostOf, person.id).catch(() => undefined)}>
                  Mute
                </button>
              )}
              {hostOf && onRemove && (
                <button type="button" onClick={() => onRemove({ id: person.id, name: person.name })}>
                  Remove
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>
      {hostOf && away.length > 0 && (
        <section className={styles.away} aria-label="Turned away">
          <h3>Turned away this call</h3>
          <ol className={styles.list}>
            {away.map((person) => (
              <li key={person.id} className={styles.person}>
                <NameTag name={person.name} size="small" muted />
                <span className={styles.actions}>
                  <button
                    type="button"
                    onClick={async () => {
                      await onLetBack?.(person);
                      setAway((all) => all.filter((one) => one.id !== person.id));
                    }}
                  >
                    Let back in
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </aside>,
    document.body,
  );
}

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Knock } from '@/server/admission';
import { letIn, waitingToJoin } from '@/server/meeting-actions';
import styles from './Knocks.module.css';

/** Someone the host just removed or refused, offered back for a few seconds. */
export type TurnedAway = Knock & { how: 'removed' | 'refused' };

type KnocksProps = {
  code: string;
  active: boolean;
  refreshKey: string;
  /** Just turned away, newest last, each with Let back in until it times out. */
  away: TurnedAway[];
  onRefuse: (person: Knock) => void;
  onLetBack: (person: TurnedAway) => Promise<void>;
};

/**
 * For the host: everyone waiting to be let in, oldest first, each with an answer, and anyone just removed or
 * refused, with a way to let them back in. The list is looked up again whenever someone knocks (`refreshKey`),
 * so nothing needs asking on a timer.
 */
export function Knocks({ code, active, refreshKey, away, onRefuse, onLetBack }: KnocksProps) {
  const [people, setPeople] = useState<Knock[]>([]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void waitingToJoin(code)
      .then((list) => current && setPeople(list))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [code, active, refreshKey]);

  const answer = (person: Knock, yes: boolean) => {
    setPeople((all) => all.filter((one) => one.id !== person.id));
    void letIn(code, person.id, yes).catch(() => undefined);
    if (!yes) onRefuse(person);
  };

  if (!active || (people.length === 0 && away.length === 0)) return null;
  return createPortal(
    <section className={styles.knocks} aria-label="Asking to join">
      {away.map((person) => (
        <div key={person.id} className={styles.knock} role="status">
          <p>
            <b>{person.name}</b> {person.how === 'removed' ? 'was removed' : 'was refused'}
          </p>
          <div className={styles.answers}>
            <button type="button" className={styles.yes} onClick={() => void onLetBack(person)}>
              Let back in
            </button>
          </div>
        </div>
      ))}
      {people.map((person) => (
        <div key={person.id} className={styles.knock}>
          <p>
            <b>{person.name}</b> wants to join
          </p>
          <div className={styles.answers}>
            <button type="button" onClick={() => answer(person, false)}>
              Refuse
            </button>
            <button type="button" className={styles.yes} onClick={() => answer(person, true)}>
              Let in
            </button>
          </div>
        </div>
      ))}
    </section>,
    document.body,
  );
}

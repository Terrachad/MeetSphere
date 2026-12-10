'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Knock } from '@/server/admission';
import { letIn, waitingToJoin } from '@/server/meeting-actions';
import styles from './Knocks.module.css';

type KnocksProps = { code: string; active: boolean; refreshKey: string };

/**
 * For the host: everyone waiting to be let in, oldest first, each with an answer. The list is looked up
 * again whenever someone knocks (`refreshKey`), so nothing needs asking on a timer.
 */
export function Knocks({ code, active, refreshKey }: KnocksProps) {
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

  const answer = (id: string, yes: boolean) => {
    setPeople((all) => all.filter((person) => person.id !== id));
    void letIn(code, id, yes).catch(() => undefined);
  };

  if (!active || people.length === 0) return null;
  return createPortal(
    <section className={styles.knocks} aria-label="Asking to join">
      {people.map((person) => (
        <div key={person.id} className={styles.knock}>
          <p>
            <b>{person.name}</b> wants to join
          </p>
          <div className={styles.answers}>
            <button type="button" onClick={() => answer(person.id, false)}>
              Refuse
            </button>
            <button type="button" className={styles.yes} onClick={() => answer(person.id, true)}>
              Let in
            </button>
          </div>
        </div>
      ))}
    </section>,
    document.body,
  );
}

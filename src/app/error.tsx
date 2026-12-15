'use client';

import { Notice } from '@/components/Notice';

/** A page that broke while it was being shown: said plainly, with a way to try again and the way back. */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Notice
      title={['Something', 'broke']}
      text="This page couldn’t be shown. Trying again usually works; if it doesn’t, start from the beginning."
      action={{ label: 'Try again', onClick: reset }}
    />
  );
}

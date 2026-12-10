import type { Metadata } from 'next';
import { Notice } from '@/components/Notice';

export const metadata: Metadata = { title: 'Not found · MeetSphere' };

export default function NotFound() {
  return <Notice title={['Nothing', 'here']} text="There’s no page at this address." />;
}

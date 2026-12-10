import { Home } from '@/features/home/Home';
import { getViewer } from '@/server/session';

export default async function HomePage() {
  return <Home viewer={await getViewer()} />;
}

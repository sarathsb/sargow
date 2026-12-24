import type { ReactNode } from 'react';
import { Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useData } from './data';
import { Empty, PageHeading } from './ui';

/** Same switch as the app's LIVE_CLASSES define. The API has its own, LIVE_CLASSES_ENABLED. */
export const liveClassesLaunched = import.meta.env.VITE_LIVE_CLASSES === 'true';

export function LiveGate({ title, children }: { title: string; children: ReactNode }) {
  const { preview } = useData();
  if (preview || liveClassesLaunched) return children;
  return <>
    <PageHeading title={title} />
    <Empty icon={Video} title="Coming soon" detail="Live classes and one-to-one tutoring are being prepared. You can keep learning with chapters and practice sets."
      action={<Link className="button" to="/learn">Explore lessons</Link>} />
  </>;
}

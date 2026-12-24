import { Award, LockKeyhole, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { dateLabel, useCopy, useData, useResource } from './data';
import type { Localized } from './types';
import { Empty, IconTile, PageHeading, PendingState } from './ui';

export const keralaDistricts = [
  'Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 'Kottayam', 'Idukki', 'Ernakulam',
  'Thrissur', 'Palakkad', 'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod',
] as const;

interface BadgeCatalogue {
  earnedCount: number;
  newlyEarned: string[];
  badges: { code: string; title: Localized; description: Localized; target: number; current: number; earnedAt: string | null }[];
}

export function Badges() {
  const { preview } = useData();
  const copy = useCopy();
  const result = useResource<BadgeCatalogue>('/progress/badges', !preview);
  return <>
    <PageHeading title="Badges" subtitle={result.data ? `${result.data.earnedCount} of ${result.data.badges.length} earned` : undefined}
      back={{ label: 'My progress', to: '/progress' }} />
    {preview ? <Empty icon={Trophy} title="Sign in to track your badges" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={result} />
      {result.data && <div className="tile-grid">{result.data.badges.map((badge) => (
        <article className="card block" key={badge.code}>
          <div className="button-row">
            <IconTile icon={badge.earnedAt ? Award : LockKeyhole} tone={badge.earnedAt ? 'warm' : 'blue'} />
            {result.data.newlyEarned.includes(badge.code) && <span className="tag">New badge</span>}
          </div>
          <h2>{copy(badge.title)}</h2>
          <p className="muted">{copy(badge.description)}</p>
          <progress className="progress-bar" value={badge.earnedAt ? badge.target : badge.current} max={badge.target} aria-label={`${copy(badge.title)} progress`} />
          <p>{badge.earnedAt ? `Earned ${dateLabel(badge.earnedAt)}` : `${badge.current} of ${badge.target}`}</p>
        </article>
      ))}</div>}
    </>}
  </>;
}

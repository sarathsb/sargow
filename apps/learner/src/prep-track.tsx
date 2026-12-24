import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { segment, withQuery } from './api';
import { useCopy, useResource } from './data';
import { useGroups } from './groups';
import type { Page, Track, TrackDetail } from './types';
import { Empty, Pagination, PendingState } from './ui';

export function usePrepTrack(slug: string, enabled: boolean) {
  return useResource<TrackDetail>(`/exams/${segment(slug)}`, enabled && Boolean(slug));
}

export function PrepTrackPicker({ slug, track, onChoose }: {
  slug: string; track?: Track; onChoose: (slug: string) => void;
}) {
  const copy = useCopy();
  const [page, setPage] = useState(1);
  const [level, setLevel] = useState('');
  const catalog = useGroups();
  const tracks = useResource<Page<Track>>(withQuery('/exams', { level: level || undefined, page, limit: 25 }));
  const options = tracks.data?.items ?? [];

  return <div className="card block">
    <div className="two-column">
      <label className="field"><span>Education level</span>
        <select value={level} onChange={(event) => { setLevel(event.target.value); setPage(1); }}>
          <option value="">All levels</option>
          {catalog.groups.filter((group) => group.hasContent).map(({ code }) => <option key={code} value={code}>{catalog.label(code)}</option>)}
        </select>
      </label>
      <label className="field"><span>Class or exam</span>
        <select value={slug} onChange={(event) => onChoose(event.target.value)}>
          <option value="">Choose from the published courses</option>
          {slug && !options.some((item) => item.slug === slug) && <option value={slug}>{copy(track?.name, slug)}</option>}
          {options.map((item) => <option key={item.id} value={item.slug}>{copy(item.name, item.slug)}</option>)}
        </select>
      </label>
    </div>
    <PendingState result={tracks} label="Loading courses…" />
    {tracks.data && <>
      {!options.length && <p className="muted">No courses are published at this level.</p>}
      <Pagination meta={tracks.data.meta} onPage={setPage} />
    </>}
  </div>;
}

export function PrepSignIn({ detail }: { detail: string }) {
  return <Empty icon={GraduationCap} title="Sign in to continue" detail={detail}
    action={<Link to="/sign-in" className="button">Sign in</Link>} />;
}

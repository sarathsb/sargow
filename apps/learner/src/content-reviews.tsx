import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Star } from 'lucide-react';
import { withQuery } from './api';
import { dateLabel, useData, useProfile, useResource } from './data';
import { ErrorState, IconTile, PendingState } from './ui';

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  user: { id: string };
}

export function ContentReviews({ entityType, entityId }: { entityType: 'EXAM' | 'MATERIAL'; entityId: string }) {
  const { api, preview } = useData();
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const path = withQuery('/reviews', { entityType, entityId });
  const reviews = useResource<Review[]>(path, !preview && open);
  const profile = useProfile();
  const own = reviews.data?.find((row) => row.user.id === profile.data?.id);
  const save = useMutation({
    mutationFn: (body: { rating: number; comment: string }) => api.request('/reviews', { method: 'POST', body: { entityType, entityId, ...body } }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/reviews', path] }),
  });
  if (preview) return null;
  return <details className="card details-card" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><span><Star size={18} />Learner reviews</span><ChevronDown size={17} /></summary>
    {open && <div className="details-body stack">
      <PendingState result={reviews} />
      {reviews.data && <>
        <form className="stack" key={JSON.stringify([own?.id, own?.rating, own?.comment])} onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) return;
          const fields = new FormData(event.currentTarget);
          const rating = Number(fields.get('rating'));
          if ([1, 2, 3, 4, 5].includes(rating)) save.mutate({ rating, comment: String(fields.get('comment') ?? '').trim() });
        }}>
          <label className="field filter-field"><span>Your rating</span><select name="rating" defaultValue={own?.rating ?? ''} required disabled={save.isPending}>
            <option value="">Choose a rating</option>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} out of 5</option>)}
          </select></label>
          <label className="field"><span>Review (optional)</span><textarea name="comment" defaultValue={own?.comment ?? ''} maxLength={2000} rows={3} disabled={save.isPending} /></label>
          {save.error && <ErrorState error={save.error} />}
          {save.isSuccess && <p role="status" className="success-text">Review saved.</p>}
          <div><button type="submit" className="button" disabled={save.isPending}>{save.isPending ? 'Saving…' : own ? 'Update review' : 'Post review'}</button></div>
        </form>
        {reviews.data.length ? <div className="card list">{reviews.data.map((row) => <article className="list-row" key={row.id}>
          <IconTile icon={Star} tone="warm" /><div><strong>{row.user.id === profile.data?.id ? 'You' : 'Learner'} · {row.rating}/5 stars</strong>
            <small>{dateLabel(row.createdAt)}</small>{row.comment && <p className="preline">{row.comment}</p>}</div>
        </article>)}</div> : <p className="muted">No reviews have been published yet.</p>}
      </>}
    </div>}
  </details>;
}

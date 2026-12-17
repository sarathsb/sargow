import { useQuery } from '@tanstack/react-query';
import { SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { localized } from '@/lib/utils';

export type Hit = { examId: string; subjectId?: string; topicId?: string; level: string | null; path: unknown[] };

/** Jump straight to a class, subject or chapter by name, on either tab. */
export function Finder({ onPick }: { onPick: (hit: Hit) => void }) {
  const [text, setText] = useState('');
  const q = text.trim();
  const hits = useQuery({
    queryKey: ['admin', 'taxonomy', 'find', q],
    queryFn: () => api<Hit[]>(`/admin/taxonomy/find?q=${encodeURIComponent(q)}`),
    enabled: q.length >= 2,
  });
  return (
    <div
      className="relative w-full max-w-72"
      // Leaving the box and its results closes them.
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setText('')}
    >
      <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        className="pl-8"
        aria-label="Find a class or chapter"
        maxLength={80}
        placeholder="Find a class or chapter"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setText('')}
      />
      {q.length >= 2 && hits.data ? (
        <ul className="absolute right-0 z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-card shadow-lg">
          {hits.data.length ? (
            hits.data.map((h) => (
              <li key={`${h.examId}-${h.subjectId ?? ''}-${h.topicId ?? ''}`}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  onClick={() => {
                    setText('');
                    onPick(h);
                  }}
                >
                  {h.path.map((p) => localized(p)).join(' › ')}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-sm text-muted-foreground">Nothing found</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

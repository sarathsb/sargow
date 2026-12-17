import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState } from '@/components/common/states';
import { Skeleton } from '@/components/ui/misc';
import { cn, localized } from '@/lib/utils';
import { taxonomy } from '../../content/api';
import { ContentSectionTabs } from '../ContentSectionTabs';
import { examsForTab, useGroups, type Tab } from '../groups';
import { ChapterFiles } from './taxonomy/ChapterFiles';
import { Finder, type Hit } from './taxonomy/Finder';
import { Pane } from './taxonomy/Pane';
import type { Node } from './taxonomy/types';

/**
 * What learners browse in the app: group, class or exam, subject, chapter. One
 * screen, three lists side by side. The selection lives in the address, so
 * coming back from an upload lands on the same chapter.
 */
export function TaxonomyPage({ tab }: { tab: Tab }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const word = tab === 'CLASSES' ? 'Classes' : 'Exams';
  const one = tab === 'CLASSES' ? 'class' : 'exam';

  const groups = useGroups();
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams });
  const list = exams.data && groups.data ? examsForTab(exams.data as Node[], groups.data, tab) : [];
  const tabGroups = (groups.data ?? []).filter((g) => g.tab === tab);
  const known = new Set((groups.data ?? []).map((g) => g.code));
  const orphans = list.filter((e) => !e.level || !known.has(e.level));
  const counts = (code: string) => list.filter((e) => e.level === code).length;

  // Open on the first group that already has something.
  const group = params.get('group') ?? tabGroups.find((g) => counts(g.code))?.code ?? tabGroups[0]?.code ?? '';
  const inGroup = group === 'NONE' ? orphans : list.filter((e) => e.level === group);
  const examId = inGroup.find((e) => e.id === params.get('exam'))?.id;
  const subjects = useQuery({ queryKey: ['admin', 'taxonomy', 'subjects', examId], queryFn: () => taxonomy.subjects(examId!), enabled: Boolean(examId) });
  const subjectId = (subjects.data as Node[] | undefined)?.find((s) => s.id === params.get('subject'))?.id;
  const topics = useQuery({ queryKey: ['admin', 'taxonomy', 'topics', subjectId], queryFn: () => taxonomy.topics(subjectId!), enabled: Boolean(subjectId) });
  const topic = (topics.data as Node[] | undefined)?.find((t) => t.id === params.get('topic'));

  const go = (next: { group?: string; exam?: string; subject?: string; topic?: string }) =>
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Record<string, string>, { replace: true });
  const open = (h: Hit) => {
    const target = groups.data?.find((g) => g.code === h.level)?.tab ?? 'CLASSES';
    const query = new URLSearchParams({ group: h.level && known.has(h.level) ? h.level : 'NONE', exam: h.examId });
    if (h.subjectId) query.set('subject', h.subjectId);
    if (h.topicId) query.set('topic', h.topicId);
    navigate(`/content/${target === 'EXAMS' ? 'exams' : 'classes'}?${query}`);
  };

  const name = (items: unknown, id?: string) => localized((items as Node[] | undefined)?.find((x) => x.id === id)?.name);
  const groupName = group === 'NONE' ? 'No group' : (tabGroups.find((g) => g.code === group)?.name.en ?? '');
  const path = [groupName, name(inGroup, examId), name(subjects.data, subjectId)].filter(Boolean);
  const chips = [
    ...tabGroups.map((g) => ({ code: g.code, label: g.name.en, count: counts(g.code), hidden: !g.isActive })),
    ...(orphans.length ? [{ code: 'NONE', label: 'No group', count: orphans.length, hidden: false }] : []),
  ];

  return (
    <PermissionGate permission="question.read" page>
      <ContentSectionTabs />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{word}</h1>
          <p className="text-sm text-muted-foreground">Pick a group, then work from left to right.</p>
        </div>
        <Finder onPick={open} />
      </div>
      {groups.isError ? (
        <ErrorState error={groups.error} onRetry={() => groups.refetch()} />
      ) : groups.isPending ? (
        <Skeleton className="h-9" />
      ) : (
        <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Groups">
          {chips.map((c) => (
            <button
              key={c.code}
              type="button"
              aria-pressed={c.code === group}
              onClick={() => go({ group: c.code })}
              className={cn(
                'rounded-md border px-2.5 py-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring',
                c.code === group ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {c.label} <span className="font-normal opacity-80">{c.count}</span>
              {c.hidden ? <span className="ml-1 text-[11px] font-normal">(hidden)</span> : null}
            </button>
          ))}
        </div>
      )}
      <p className="mb-2 min-h-5 text-sm text-muted-foreground" aria-live="polite">
        {path.join(' › ')}
      </p>
      <div className="grid h-[calc(100vh-20rem)] min-h-96 grid-cols-3 gap-3">
        <Pane
          step={1}
          title={word}
          kind="exams"
          items={inGroup}
          isPending={exams.isPending}
          error={exams.error}
          selected={examId}
          onSelect={(id) => go({ group, exam: id })}
          parent={group || undefined}
          canAdd={group !== 'NONE'}
          waiting="Add a group on the Groups tab first."
          addPlaceholder={`New ${one} name`}
          emptyText={`Nothing here yet. Type a name above and press Enter.`}
        />
        <Pane
          step={2}
          title="Subjects"
          kind="subjects"
          items={subjects.data as Node[] | undefined}
          isPending={subjects.isPending}
          error={subjects.error}
          selected={subjectId}
          onSelect={(id) => go({ group, exam: examId, subject: id })}
          parent={examId}
          waiting={`Pick ${tab === 'CLASSES' ? 'a class' : 'an exam'} in list 1.`}
          addPlaceholder="New subject name"
          emptyText="No subjects yet. Type a name above and press Enter."
        />
        <Pane
          step={3}
          title="Chapters"
          kind="topics"
          items={topics.data as Node[] | undefined}
          isPending={topics.isPending}
          error={topics.error}
          selected={topic?.id}
          onSelect={(id) => go({ group, exam: examId, subject: subjectId, topic: id })}
          // Stay on the list, so several chapters can be typed in a row.
          onAdded={() => {}}
          parent={subjectId}
          waiting="Pick a subject in list 2."
          addPlaceholder="New chapter name"
          emptyText="No chapters yet. Type a name above and press Enter."
        />
      </div>
      {topic && examId && subjectId ? (
        <ChapterFiles
          examId={examId}
          subjectId={subjectId}
          topicId={topic.id}
          title={localized(topic.name)}
          onClose={() => go({ group, exam: examId, subject: subjectId })}
        />
      ) : null}
    </PermissionGate>
  );
}

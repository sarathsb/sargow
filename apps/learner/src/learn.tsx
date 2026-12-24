import { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, ChevronDown, FileText, GraduationCap, Image, ListChecks, LockKeyhole, Shapes, Sparkles, Video, Zap } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { segment, withQuery } from './api';
import { ContentReviews } from './content-reviews';
import { useGroups } from './groups';
import { rememberChapter, useCopy, useData, useProfile, useResource } from './data';
import { RichText } from './rich-text';
import type { Material, Page, PastQuestion, Quiz, Track, TrackDetail } from './types';
import { BookmarkButton, Empty, FilterGroup, IconTile, PageHeading, Pagination, PendingState, titleCase } from './ui';
import { ChapterWritten } from './written';

export function Learn() {
  const [params, setParams] = useSearchParams();
  const level = params.get('level')?.slice(0, 40) || undefined;
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const copy = useCopy();
  const catalog = useGroups();
  const group = catalog.groups.find((row) => row.code === level);
  const list = useResource<Page<Track>>(withQuery('/exams', { level, page, limit: 18 }), group?.hasContent !== false);

  return <>
    <PageHeading title="Learn" subtitle="Choose your class, exam or course to browse subjects and chapters."
      action={<div className="button-row">
        <Link className="button secondary" to="/exam-prep"><GraduationCap size={17} />Exam preparation</Link>
        <Link className="button secondary" to="/learn/library"><FileText size={17} />Study material library</Link>
      </div>} />
    <PendingState result={catalog} label="Loading classes and exams…" />
    {catalog.groups.length > 0 && <nav className="group-grid" aria-label="Classes and exams">
      <Link className="group-tile" to="/learn" aria-current={level ? undefined : 'true'}><strong>All</strong><small>Every class and exam</small></Link>
      {catalog.groups.map((row) => <Link className={`group-tile ${row.hasContent ? '' : 'soon'}`} key={row.code}
        to={withQuery('/learn', { level: row.code })} aria-current={level === row.code ? 'true' : undefined}>
        <strong>{catalog.label(row.code)}</strong><small>{row.hasContent ? row.caption : 'Coming soon'}</small>
      </Link>)}
    </nav>}
    {group?.hasContent === false ? <Empty icon={GraduationCap} title="Coming soon"
      detail={`${catalog.label(group.code)} is being prepared. Choose another class or exam for now.`} /> : <>
      <PendingState result={list} label="Loading the course catalog…" />
      {list.data && (list.data.items.length ? <>
        <div className="tile-grid">{list.data.items.map((track) => (
          <Link className="card tile-link" to={`/learn/track/${segment(track.slug)}`} key={track.id}>
            <IconTile icon={GraduationCap} tone={track.level === 'COMPETITIVE' ? 'purple' : 'blue'} />
            <h2>{copy(track.name, track.slug)}</h2>
            {track.description && <p className="line-clamp">{copy(track.description)}</p>}
            <span className="tag">{copy(track.category?.name) || catalog.label(track.level) || 'Course'}</span>
          </Link>
        ))}</div>
        <Pagination meta={list.data.meta} onPage={(next) => setParams(level ? { level, page: String(next) } : { page: String(next) })} />
      </> : <Empty icon={GraduationCap} title="No published courses here yet" detail="Choose another class or exam to see what’s available." />)}
    </>}
  </>;
}

export function TrackPage() {
  const { slug = '' } = useParams();
  const copy = useCopy();
  const result = useResource<TrackDetail | null>(`/exams/${segment(slug)}`);
  const track = result.data;
  return <>
    <PageHeading title={track ? copy(track.name, slug) : 'Course'} subtitle={copy(track?.description)} back={{ to: '/learn', label: 'Learn' }}
      action={track && <div className="button-row">
        <Link className="button secondary" to={withQuery('/exam-prep', { trackSlug: slug })}><GraduationCap size={17} />Exam preparation</Link>
        <Link className="button secondary" to={withQuery('/exam-notices', { trackSlug: slug })}><CalendarDays size={17} />Exam notices</Link>
        <Link className="button secondary" to={withQuery('/practice', { type: 'mock', examSlug: slug })}><ListChecks size={17} />Course mock tests</Link>
      </div>} />
    <PendingState result={result} />
    {track && (track.subjects.length ? track.subjects.map((subject, index) => (
      <details className="card details-card" key={subject.id} open={index === 0}>
        <summary><span><BookOpen size={19} /> {copy(subject.name)}</span><ChevronDown size={18} /></summary>
        {subject.topics.map((topic) => <Link key={topic.id} className="list-row" to={`/chapter/${segment(slug)}/${segment(topic.id)}`}>
          <IconTile icon={FileText} /><div><strong>{copy(topic.name)}</strong><small>{copy(topic.description)}</small></div>
          <span className="push text-link">Open chapter</span>
        </Link>)}
        {!subject.topics.length && <p className="details-body">Chapters are being prepared for this subject.</p>}
      </details>
    )) : <Empty icon={BookOpen} title="Chapters are on the way" detail="Published chapters will appear here." />)}
    {result.isSuccess && !track && <Empty title="Course unavailable" />}
    {track && <ContentReviews key={track.id} entityId={track.id} entityType="EXAM" />}
  </>;
}

const chapterTabs = [['notes', 'Notes'], ['videos', 'Videos'], ['resources', 'Resources'], ['past', 'Previous questions'], ['quiz', 'Quizzes'], ['written', 'Written practice']] as const;
type ChapterTab = typeof chapterTabs[number][0];

export function Chapter() {
  const { slug = '', topicId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = chapterTabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'notes';
  const [page, setPage] = useState(1);
  const track = useResource<TrackDetail>(`/exams/${segment(slug)}`);
  const profile = useProfile();
  const copy = useCopy();
  const trackData = track.data;
  const subject = trackData?.subjects.find((item) => item.topics.some((topic) => topic.id === topicId));
  const topic = subject?.topics.find((item) => item.id === topicId);
  const valid = Boolean(topic);
  useChapterTime(valid && Boolean(profile.data), topicId);
  const materials = useResource<Page<Material>>(withQuery('/study-materials', { topicId, page, limit: 100 }), valid && ['notes', 'videos', 'resources'].includes(tab));
  const past = useResource<PastQuestion[]>(withQuery('/questions/pyq', { topicId }), valid && tab === 'past');
  const quizzes = useResource<Quiz[]>(withQuery('/quizzes', { topicId }), valid && tab === 'quiz');

  useEffect(() => {
    if (!topic || !subject || !trackData || !profile.data) return;
    rememberChapter(profile.data.id, { id: topic.id, title: topic.name, subject: subject.name, trackTitle: trackData.name, track: slug });
  }, [topic, subject, trackData, profile.data, slug]);

  const materialResults = (materials.data?.items ?? []).filter((item) => {
    const kind = materialKind(item);
    if (tab === 'notes') return kind === 'NOTE' || kind === 'TOPIC_REVIEW';
    if (tab === 'videos') return kind === 'VIDEO';
    return !['NOTE', 'VIDEO', 'TOPIC_REVIEW'].includes(kind);
  });

  return <>
    <PageHeading title={topic ? copy(topic.name) : 'Chapter'} subtitle={copy(topic?.description) || copy(subject?.name)}
      back={{ to: `/learn/track/${segment(slug)}`, label: copy(trackData?.name, 'Course') }}
      action={topic && <div className="button-row">
        <Link className="button secondary" to={withQuery('/mithru', { topicId, trackSlug: slug })}><Sparkles size={17} />Ask Mithru</Link>
        <Link className="button secondary" to={withQuery('/revision', { topicId, trackSlug: slug })}><FileText size={17} />Quick revision</Link>
        <BookmarkButton id={topic.id} type="TOPIC" title={topic.name} meta={{ examSlug: slug }} />
      </div>} />
    <PendingState result={track} />
    {track.isSuccess && !topic && <Empty icon={BookOpen} title="Chapter unavailable" />}
    {topic && <>
      <FilterGroup items={chapterTabs} value={tab} onChange={(next: ChapterTab) => { setPage(1); setParams({ tab: next }); }} label="Chapter content" />
      {tab === 'past' ? <>
        <div className="button-row"><Link className="button secondary" to={withQuery('/exam-prep', { trackSlug: slug, tab: 'past', topicId })}>Practise past questions</Link></div>
        <PendingState result={past} />
        {past.data && (past.data.length ? past.data.map((item) => (
          <details className="card details-card" key={item.id}>
            <summary><span>{copy(item.stem)}</span><ChevronDown size={18} /></summary>
            <div className="details-body stack">
              <span className="muted">{[item.year, item.source].filter(Boolean).join(' · ')}</span>
              {item.locked ? <Link className="text-link" to="/premium">View Premium plans</Link> : <RichText value={copy(item.explanation, 'An explanation has not been published.')} />}
            </div>
          </details>
        )) : <Empty icon={FileText} title="No previous questions yet" />)}
      </> : tab === 'quiz' ? <>
        <PendingState result={quizzes} />
        {quizzes.data && (quizzes.data.length ? <div className="card list">{quizzes.data.map((quiz) => (
          <Link className="list-row" to={`/practice/quiz/${segment(quiz.id)}`} key={quiz.id}>
            <IconTile icon={Zap} tone="purple" /><div><strong>{copy(quiz.title)}</strong><small>{quiz._count?.questions ?? 0} questions</small></div>
            {quiz.isPremium && <span className="tag push">Premium</span>}
          </Link>
        ))}</div> : <Empty icon={Zap} title="No quizzes published for this chapter" />)}
      </> : tab === 'written' ? <ChapterWritten topicId={topicId} trackSlug={slug} /> : <>
        <PendingState result={materials} />
        {materials.data && <>
          {materialResults.length ? <div className="card list">{materialResults.map((material) => (
            <MaterialRow key={material.id} material={material} />
          ))}</div> : <Empty icon={tab === 'videos' ? Video : FileText} title={`No ${tab} on this page`} />}
          <Pagination meta={materials.data.meta} onPage={setPage} />
        </>}
      </>}
    </>}
  </>;
}

function useChapterTime(enabled: boolean, topicId: string) {
  const { api } = useData();
  const queries = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let visibleSince: number | null = null;
    const controller = new AbortController();
    const reset = () => { visibleSince = document.visibilityState === 'visible' && document.hasFocus() ? Date.now() : null; };
    reset();
    const timer = window.setInterval(() => {
      if (visibleSince === null || Date.now() - visibleSince < 60_000) return;
      visibleSince = Date.now();
      void api.request('/me/study-time', { method: 'POST', signal: controller.signal, body: { seconds: 60, topicId } })
        .then(() => queries.invalidateQueries({ queryKey: ['/me/today'] })).catch(() => undefined);
    }, 1000);
    document.addEventListener('visibilitychange', reset);
    window.addEventListener('focus', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.clearInterval(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', reset);
      window.removeEventListener('focus', reset);
      window.removeEventListener('blur', reset);
    };
  }, [api, enabled, queries, topicId]);
}

function materialKind(material: Material) {
  if (material.kind) return material.kind;
  if (material.materialType === 'NOTES' || material.materialType === 'ARTICLE') return 'NOTE';
  return material.materialType;
}

function MaterialRow({ material }: { material: Material }) {
  const copy = useCopy();
  const kind = materialKind(material);
  return <Link className="list-row" to={`/materials/${segment(material.id)}`}>
    <IconTile icon={kind === 'VIDEO' ? Video : kind === 'IMAGE' ? Image : kind === 'CONCEPT_MAP' ? Shapes : FileText} tone="teal" />
    <div><strong>{copy(material.title)}</strong><small>{copy(material.description) || titleCase(kind)}</small></div>
    {material.isPremium && <span className="tag push"><LockKeyhole size={13} />Premium</span>}
  </Link>;
}

export function Library() {
  const [page, setPage] = useState(1);
  const list = useResource<Page<Material>>(withQuery('/study-materials', { page, limit: 20 }));
  return <>
    <PageHeading title="Study material library" subtitle="Open published notes, videos and resources." back={{ label: 'Learn', to: '/learn' }} />
    <PendingState result={list} />
    {list.data && (list.data.items.length ? <>
      <div className="card list">{list.data.items.map((material) => <MaterialRow key={material.id} material={material} />)}</div>
      <Pagination meta={list.data.meta} onPage={setPage} />
    </> : <Empty icon={FileText} title="No resources published yet" />)}
  </>;
}

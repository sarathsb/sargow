import { useState } from 'react';
import { Bell, BookOpen, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Search } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, segment, withQuery } from './api';
import { dateLabel, secureUrl, useCopy, useData, useResource } from './data';
import { PrepSignIn, PrepTrackPicker, usePrepTrack } from './prep-track';
import type { Localized } from './types';
import { Empty, ErrorState, FilterGroup, PageHeading, PendingState, titleCase } from './ui';

const noticeKinds = {
  APPLY_LAST: 'Application deadline', EXAM: 'Exam', RESULT: 'Result', SCHOLARSHIP: 'Scholarship', FEE_LAST: 'Fee deadline',
};
interface Notice {
  id: string; kind: keyof typeof noticeKinds; title: Localized; date: string; sourceUrl: string | null;
  exam: { slug: string; name: Localized } | null; following: boolean;
}

export function ExamNotices() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<'all' | 'following'>('all');
  const slug = (params.get('trackSlug') ?? '').slice(0, 120);
  const { preview } = useData();
  const track = usePrepTrack(slug, !preview);
  const notices = useResource<Notice[]>(withQuery('/exam-notices', { trackSlug: slug }), !preview);
  const rows = notices.data?.filter((item) => filter === 'all' || item.following);
  return <>
    <PageHeading title="Exam dates and deadlines" subtitle="Follow exam, application and scholarship dates to get reminders."
      back={{ label: 'Exam prep', to: withQuery('/exam-prep', { trackSlug: slug }) }} />
    {preview ? <PrepSignIn detail="Sign in to see upcoming notices and follow the dates you need." /> : <div className="stack">
      <PrepTrackPicker slug={slug} track={track.data} onChoose={(trackSlug) => setParams(trackSlug ? { trackSlug } : {})} />
      <FilterGroup items={[[ 'all', 'All upcoming' ], [ 'following', 'Following' ]]} value={filter}
        label="Notice filters" onChange={setFilter} />
      <PendingState result={notices} />
      {rows && (rows.length ? <div className="tile-grid">{rows.map((row) => <NoticeCard key={row.id} row={row} />)}</div>
        : <Empty icon={CalendarDays} title={filter === 'following' ? 'No followed notices here yet' : 'No upcoming dates here yet'} />)}
    </div>}
  </>;
}

function NoticeCard({ row }: { row: Notice }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const source = secureUrl(row.sourceUrl);
  const title = copy(row.title);
  const follow = useMutation({
    mutationFn: () => api.request<{ following: boolean }>(`/exam-notices/${segment(row.id)}/follow`, { method: row.following ? 'DELETE' : 'POST' }),
    onSuccess: ({ following }) => {
      queries.setQueriesData<Notice[]>({ queryKey: ['/exam-notices'] }, (notices) => notices?.map((notice) => notice.id === row.id ? { ...notice, following } : notice));
    },
  });
  return <article className="card block">
    <span className="tag">{noticeKinds[row.kind] ?? titleCase(row.kind)}</span>
    <h2>{title}</h2><p><time dateTime={row.date.slice(0, 10)}>{dateLabel(row.date)}</time>{row.exam && ` · ${copy(row.exam.name)}`}</p>
    {follow.error && <ErrorState error={follow.error} />}
    <div className="button-row">
      <button className={`button${row.following ? ' secondary' : ''}`} type="button" aria-label={`Follow ${title}`} aria-pressed={row.following}
        disabled={follow.isPending} onClick={() => follow.mutate()}><Bell size={16} />{row.following ? 'Following' : 'Follow'}</button>
      {source && <a className="text-link" href={source} target="_blank" rel="noreferrer">Official notice</a>}
    </div>
  </article>;
}

export interface DictionaryEntry {
  word: string; phonetic: string | null; source: string | null; license: string | null;
  meanings: { partOfSpeech: string; definitions: { text: string; example: string | null }[]; synonyms: string[] }[];
}

export function DictionaryResult({ entry }: { entry: DictionaryEntry }) {
  const source = secureUrl(entry.source);
  return <article className="card block">
    <h2>{entry.word}</h2>{entry.phonetic && <p className="muted">{entry.phonetic}</p>}
    {entry.meanings.map((meaning, index) => <section className="stack" key={index}>
      <h3>{meaning.partOfSpeech ? titleCase(meaning.partOfSpeech) : 'Meaning'}</h3>
      <ol>{meaning.definitions.map((definition, offset) => <li key={offset}>
        {definition.text}{definition.example && <p className="muted">“{definition.example}”</p>}
      </li>)}</ol>
      {meaning.synonyms.length > 0 && <p className="muted">Synonyms · {meaning.synonyms.join(', ')}</p>}
    </section>)}
    {(source || entry.license) && <p className="muted">{entry.license}{source && <> <a className="text-link" href={source} target="_blank" rel="noreferrer">Dictionary source</a></>}</p>}
  </article>;
}

export function Dictionary() {
  const { preview } = useData();
  const [input, setInput] = useState('');
  const [word, setWord] = useState('');
  const [invalid, setInvalid] = useState(false);
  const entry = useResource<DictionaryEntry>(`/dictionary/${segment(word)}`, !preview && Boolean(word));
  const missing = entry.error instanceof ApiError && entry.error.status === 404;
  return <>
    <PageHeading title="English dictionary" subtitle="Look up definitions, examples and synonyms." />
    {preview ? <PrepSignIn detail="Sign in to look up words in the live dictionary." /> : <>
      <form role="search" className="search-page-form" onSubmit={(event) => {
        event.preventDefault();
        const term = input.trim().toLowerCase();
        if (!/^[a-z][a-z' -]{0,39}$/.test(term)) { setWord(''); setInvalid(true); return; }
        setInvalid(false);
        if (term === word) { void entry.refetch(); return; }
        setWord(term);
      }}>
        <input value={input} onChange={(event) => { setInput(event.target.value); setInvalid(false); }} type="search" name="word" aria-label="English word"
          aria-invalid={invalid} aria-describedby={invalid ? 'dictionary-input-error' : undefined} maxLength={40} placeholder="Enter an English word" required />
        <button className="button" type="submit" disabled={Boolean(word) && entry.isFetching}><Search size={18} />Look up</button>
      </form>
      {invalid && <p className="field-error" id="dictionary-input-error" role="alert">Enter an English word using letters, spaces, apostrophes or hyphens.</p>}
      {word && (missing ? <Empty icon={BookOpen} title={`No definition found for “${word}”`} detail="Try a different spelling or the base form." /> : <PendingState result={entry} />)}
      {entry.data && <DictionaryResult entry={entry.data} />}
    </>}
  </>;
}

export function Support() {
  const { api, preview } = useData();
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const ticket = useMutation({
    mutationFn: () => api.request<{ id: string }>('/support/tickets', { method: 'POST', body: { subject: subject.trim(), description: description.trim() } }),
    onSuccess: () => { setSubject(''); setDescription(''); },
  });
  return <>
    <PageHeading title="Support" subtitle="Send the Sargow team a question or describe a problem with your account." back={{ label: 'Settings', to: '/settings' }} />
    {preview ? <PrepSignIn detail="Sign in to submit a support ticket for your account." /> : <>
      {ticket.data && <section className="card block" role="status">
        <h2>Support ticket sent</h2><p>Reference {ticket.data.id}</p>
        <div><button className="button secondary" type="button" onClick={() => ticket.reset()}>Send another ticket</button></div>
      </section>}
      {!ticket.data && <form className="card form-card" onSubmit={(event) => {
        event.preventDefault();
        if (!ticket.isPending && subject.trim().length >= 3 && description.trim().length >= 3) ticket.mutate();
      }}>
        <h2>Contact support</h2>
        <label className="field"><span>Subject</span><input value={subject} onChange={(event) => setSubject(event.target.value)} required minLength={3} maxLength={160} disabled={ticket.isPending} /></label>
        <label className="field"><span>What happened?</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} required minLength={3} maxLength={4000} rows={5} disabled={ticket.isPending} /></label>
        {ticket.error && <ErrorState error={ticket.error} />}
        <div><button className="button" type="submit" disabled={ticket.isPending || subject.trim().length < 3 || description.trim().length < 3}><CircleHelp size={17} />{ticket.isPending ? 'Sending…' : 'Send ticket'}</button></div>
      </form>}
    </>}
  </>;
}

interface Banner { id: string; title: Localized; imageUrl: string; linkUrl: string | null; }

export function HomeBanners() {
  const { preview } = useData();
  const banners = useResource<Banner[]>('/banners', !preview);
  const [index, setIndex] = useState(0);
  const rows = (banners.data ?? []).flatMap((row) => {
    const image = secureUrl(row.imageUrl);
    return image ? [{ ...row, image }] : [];
  });
  if (!rows.length) return null;
  const position = index % rows.length;
  const row = rows[position];
  return <section className="card banner-card" aria-label="Sargow announcements">
    <BannerContent key={row.id} row={row} />
    {rows.length > 1 && <div className="pagination">
      <button className="button secondary compact" type="button" aria-label="Previous announcement" onClick={() => setIndex((position + rows.length - 1) % rows.length)}><ChevronLeft size={18} /></button>
      <span aria-live="polite">{position + 1} of {rows.length}</span>
      <button className="button secondary compact" type="button" aria-label="Next announcement" onClick={() => setIndex((position + 1) % rows.length)}><ChevronRight size={18} /></button>
    </div>}
  </section>;
}

const bannerAliases: Record<string, string> = {
  '/exam-dates': '/exam-notices', '/exam-papers': '/exam-prep?tab=papers', '/challenge': '/exam-prep?tab=challenge',
  '/past-practice': '/exam-prep?tab=past', '/most-asked': '/exam-prep?tab=most-asked', '/marks': '/exam-prep?tab=targets',
  '/target': '/exam-prep?tab=targets', '/home': '/',
};

function BannerContent({ row }: { row: Banner & { image: string } }) {
  const copy = useCopy();
  const [imageFailed, setImageFailed] = useState(false);
  const title = copy(row.title, 'Sargow announcement');
  const content = imageFailed ? <span className="banner-title">{title}</span> : <img src={row.image} alt={title} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />;
  const external = secureUrl(row.linkUrl);
  if (external) return <a href={external} target="_blank" rel="noreferrer">{content}</a>;
  const path = row.linkUrl;
  if (path?.startsWith('/') && !path.startsWith('//') && !path.includes('\\')) {
    const practice = /^\/(quiz|mock)\/([\w-]+)$/.exec(path);
    const destination = practice ? `/practice/${practice[1]}/${practice[2]}` : bannerAliases[path] ?? path;
    return <Link to={destination}>{content}</Link>;
  }
  return content;
}

import { useState, type FormEvent } from 'react';
import { Bell, BookOpen, Bookmark, Check, FileText, GraduationCap, Heart, ListChecks, Newspaper, RefreshCw, Search, Settings2, Trash2, Zap } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateTime, learningPath, secureUrl, useCopy, useData, useProfile, useResource } from './data';
import { notificationInbox } from './notification-preferences';
import { RichText } from './rich-text';
import type { Article, Bookmark as BookmarkRecord, Notification, Page, SearchItem } from './types';
import { BookmarkButton, Empty, ErrorState, FilterGroup, IconTile, PageHeading, Pagination, PendingState, titleCase } from './ui';

function bookmarkPath(item: BookmarkRecord) {
  const id = segment(item.entityId);
  const track = item.meta?.examSlug ?? item.meta?.trackSlug;
  switch (item.entityType.toUpperCase()) {
    case 'MATERIAL': return `/materials/${id}`;
    case 'TOPIC': return track ? `/chapter/${segment(track)}/${id}` : null;
    case 'QUIZ': return `/practice/quiz/${id}`;
    case 'MOCK_TEST': return `/practice/mock/${id}`;
    case 'BLOG': return item.meta?.slug ? `/feed/article/${segment(item.meta.slug)}` : null;
    default: return null;
  }
}

export function Bookmarks() {
  const list = useResource<BookmarkRecord[]>('/users/me/bookmarks');
  const copy = useCopy();
  const { api } = useData();
  const queries = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: string) => api.request(`/users/me/bookmarks/${segment(id)}`, { method: 'DELETE' }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/users/me/bookmarks'] }),
  });
  return <>
    <PageHeading title="Bookmarks" subtitle="Return to saved chapters, resources and practice sets." />
    <PendingState result={list} />
    {remove.error && <ErrorState error={remove.error} />}
    {list.data && (list.data.length ? <div className="card list">{list.data.map((row) => {
      const path = bookmarkPath(row);
      return <div className="list-row" key={row.id}>
        <IconTile icon={Bookmark} />
        <div>{path ? <Link className="bookmark-link" to={path}><strong>{copy(row.title, 'Saved item')}</strong></Link> : <strong>{copy(row.title, 'Saved item')}</strong>}
          <small>{titleCase(row.entityType)}</small>
        </div>
        <button className="icon-button push" type="button" disabled={remove.isPending} aria-label={`Remove ${copy(row.title, 'bookmark')}`}
          onClick={() => remove.mutate(row.id)}><Trash2 size={17} /></button>
      </div>;
    })}</div> : <Empty icon={Bookmark} title="Nothing saved" detail="Use Save on a chapter, resource or practice set." />)}
  </>;
}

const searchTypes = {
  exam: { route: '/learn/track', label: 'Course', icon: GraduationCap },
  material: { route: '/materials', label: 'Study material', icon: FileText },
  quiz: { route: '/practice/quiz', label: 'Quiz', icon: Zap },
  mock: { route: '/practice/mock', label: 'Mock test', icon: ListChecks },
  blog: { route: '/feed/article', label: 'Article', icon: Newspaper },
};

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').trim().slice(0, 100);
  const result = useResource<{ items: SearchItem[] }>(withQuery('/search', { q: query, limit: 40 }), Boolean(query));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get('query') ?? '').trim();
    setParams(term ? { q: term } : {});
  }

  return <>
    <PageHeading title="Search" subtitle="Find courses, study materials, practice sets and articles." />
    <form className="search-page-form" role="search" onSubmit={submit} key={query}>
      <input aria-label="Search terms" type="search" name="query" defaultValue={query} placeholder="What do you want to study?" maxLength={100} />
      <button className="button" type="submit"><Search size={18} />Search</button>
    </form>
    {query && <PendingState result={result} />}
    {query && result.data && (result.data.items.length ? <div className="card list">{result.data.items.map((item) => {
      const type = searchTypes[item.type];
      if (!type) return null;
      const slug = item.type === 'exam' || item.type === 'blog' ? item.slug : item.id;
      return <Link className="list-row" to={`${type.route}/${segment(slug)}`} key={`${item.type}/${item.id}`}>
        <IconTile icon={type.icon} /><div><strong>{item.title}</strong><small>{type.label}</small></div>
      </Link>;
    })}</div> : <Empty icon={Search} title={`No results for “${query}”`} detail="Try a shorter term or a different spelling." />)}
  </>;
}

const feedTabs = [['articles', 'Articles'], ['NEWS', 'News'], ['CURRENT_AFFAIRS', 'Current affairs'], ['GK', 'General knowledge']] as const;
type FeedTab = typeof feedTabs[number][0];

export function Feed() {
  const [tab, setTab] = useState<FeedTab>('articles');
  const [page, setPage] = useState(1);
  const copy = useCopy();
  const articles = tab === 'articles';
  const list = useResource<Page<Article>>(articles ? withQuery('/blogs', { page }) : withQuery('/feed', { page, kind: tab }));
  return <>
    <PageHeading title="Study feed" subtitle="Read articles, current affairs and general knowledge published by Sargow." />
    <FilterGroup items={feedTabs} value={tab} onChange={(next: FeedTab) => { setPage(1); setTab(next); }} label="Feed categories" />
    <PendingState result={list} />
    {list.data && (list.data.items.length ? <>
      <div className="tile-grid">{list.data.items.map((item) => {
        const title = copy(item.title);
        const sourceUrl = secureUrl(item.sourceUrl);
        const content = <><IconTile icon={articles ? BookOpen : Newspaper} tone="teal" /><h2>{title}</h2>
          {(item.excerpt || item.summary) && <p>{copy(item.excerpt ?? item.summary)}</p>}</>;
        return articles ? <Link className="card tile-link" key={item.id} to={`/feed/article/${segment(item.slug)}`}>{content}</Link>
          : <article className="card tile-link" key={item.id}>{content}
            {sourceUrl && <a className="text-link" href={sourceUrl} target="_blank" rel="noreferrer">{item.sourceName || 'Read source'}</a>}
          </article>;
      })}</div>
      <Pagination meta={list.data.meta} onPage={setPage} />
    </> : <Empty icon={Newspaper} title="Nothing published in this section yet" />)}
  </>;
}

export function ArticlePage() {
  const { slug = '' } = useParams();
  const result = useResource<Article>(`/blogs/${segment(slug)}`);
  const copy = useCopy();
  const { preview } = useData();
  return <>
    <PageHeading title={copy(result.data?.title, 'Article')} subtitle={copy(result.data?.excerpt)}
      back={{ label: 'Study feed', to: '/feed' }} action={result.data && <BookmarkButton type="BLOG" id={result.data.id}
        title={result.data.title} meta={{ slug }} />} />
    <PendingState result={result} />
    {result.data && <article className="card block"><RichText value={copy(result.data.body, 'This article has no text yet.')} /></article>}
    {result.data && !preview && <Discussion articleId={result.data.id} key={result.data.id} />}
  </>;
}

function Discussion({ articleId }: { articleId: string }) {
  const { api } = useData();
  const profile = useProfile();
  const queries = useQueryClient();
  const [body, setBody] = useState('');
  const base = `/blogs/${segment(articleId)}`;
  const comments = useResource<{ id: string; body: string; createdAt: string; user: { id: string; displayName: string | null } }[]>(`${base}/comments`);
  const likes = useResource<string[]>('/blogs/me/likes');
  const liked = likes.data?.includes(articleId) ?? false;
  const toggle = useMutation({
    mutationFn: () => api.request(`${base}/like`, { method: liked ? 'DELETE' : 'PUT' }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/blogs/me/likes'] }),
  });
  const comment = useMutation({
    mutationFn: (remove?: string) => remove
      ? api.request(`/blogs/comments/${segment(remove)}`, { method: 'DELETE' })
      : api.request(`${base}/comments`, { method: 'POST', body: { body: body.trim() } }),
    onSuccess: async (_result, remove) => {
      if (!remove) setBody('');
      await queries.invalidateQueries({ queryKey: [`${base}/comments`] });
    },
  });
  return <section className="card block">
    <div className="section-heading"><h2>Discussion</h2>
      <button className="button secondary" type="button" aria-pressed={liked} disabled={!likes.data || toggle.isPending}
        onClick={() => toggle.mutate()}><Heart size={16} fill={liked ? 'currentColor' : 'none'} />{liked ? 'Liked' : 'Like article'}</button>
    </div>
    {(toggle.error || likes.error) && <ErrorState error={toggle.error ?? likes.error} />}
    <form className="stack" onSubmit={(event) => { event.preventDefault(); if (body.trim() && !comment.isPending) comment.mutate(undefined); }}>
      <label className="field"><span>Add a comment</span><textarea value={body} onChange={(event) => setBody(event.target.value)} disabled={comment.isPending} required maxLength={1000} rows={3} /></label>
      <div><button className="button" disabled={!body.trim() || comment.isPending}>Post comment</button></div>
    </form>
    {comment.error && <ErrorState error={comment.error} />}
    <PendingState result={comments} />
    {comments.data?.length === 0 && <p className="muted">No comments yet.</p>}
    {comments.data?.map((row) => <article className="list-row" key={row.id}>
      <div><strong>{row.user.id === profile.data?.id ? 'You' : 'Learner'}</strong><p className="preline">{row.body}</p><small>{dateTime(row.createdAt)}</small></div>
      {row.user.id === profile.data?.id && <button className="button secondary push" disabled={comment.isPending} type="button" onClick={() => {
        if (window.confirm('Delete your comment?')) comment.mutate(row.id);
      }}>Delete</button>}
    </article>)}
  </section>;
}

export function Notifications() {
  const endpoint = notificationInbox;
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const { api, preview } = useData();
  const list = useResource<Notification[]>(withQuery(endpoint, { filter: !preview && filter === 'unread' ? filter : undefined }));
  const unread = useResource<{ unreadCount: number }>(`${endpoint}/unread-count`);
  const queries = useQueryClient();
  const markRead = useMutation({
    mutationFn: (id: string | null) => id
      ? api.request(`${endpoint}/${segment(id)}/read`, { method: 'PATCH' })
      : api.request(`${endpoint}/read-all`, { method: 'POST' }),
    onSuccess: () => Promise.all([endpoint, `${endpoint}/unread-count`].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  const rows = list.data?.filter((row) => filter === 'all' || !row.readAt);
  return <>
    <PageHeading title="Notifications" subtitle="See study reminders and updates from Sargow."
      action={<div className="button-row">
        <Link className="button secondary" to="/notification-preferences"><Settings2 size={17} />Preferences</Link>
        <button className="button secondary" type="button" disabled={list.isFetching} onClick={() => {
          void list.refetch();
          void unread.refetch();
        }}><RefreshCw size={17} />Refresh</button>
        <button className="button secondary" type="button" disabled={!(unread.data?.unreadCount || list.data?.some((row) => !row.readAt)) || markRead.isPending}
          onClick={() => markRead.mutate(null)}><Check size={17} />Mark all as read</button>
      </div>} />
    <FilterGroup items={[['all', 'All'], ['unread', 'Unread']]} value={filter} onChange={setFilter} label="Notification status" />
    <PendingState result={list} />
    {markRead.error && <ErrorState error={markRead.error} />}
    {rows && (rows.length ? <div className="card list">{rows.map((row) => {
      const campaign = row.data?.type === 'MARKETING_CAMPAIGN' ? row.data.campaignId : undefined;
      const link = campaign && secureUrl(row.data?.linkUrl);
      const route = notificationPath(row.data?.route);
      const open = () => { if (!row.readAt && !markRead.isPending) markRead.mutate(row.id); };
      return <article className="list-row" key={row.id}>
        <IconTile icon={Bell} tone={row.readAt ? 'blue' : 'purple'} />
        <div><strong>{row.title}</strong><p className="muted preline">{row.body}</p><small>{dateTime(row.createdAt)}</small>
          {link ? <a className="text-link" href={link} target="_blank" rel="noreferrer" onClick={() => {
            open();
            void api.request(`/campaigns/${segment(campaign)}/events`, { method: 'POST', body: { type: 'clicked' } }).catch(() => undefined);
          }}>Open update</a> : route && <Link className="text-link" to={route} onClick={open}>Open update</Link>}
        </div>
        {!row.readAt && <button className="button secondary compact push" type="button" disabled={markRead.isPending}
          onClick={() => markRead.mutate(row.id)}>Mark as read</button>}
      </article>;
    })}</div> : <Empty icon={Bell} title={filter === 'unread' ? 'No unread notifications' : 'You’re all caught up'} />)}
  </>;
}

function notificationPath(route?: string) {
  if (route === '/home') return '/';
  if (route === '/institute' || route?.startsWith('/institute/')) return '/institute';
  if (route && ['/family', '/parent', '/teach-today', '/exam-dates', '/study-plan', '/revision'].includes(route)) return route;
  return learningPath(route);
}

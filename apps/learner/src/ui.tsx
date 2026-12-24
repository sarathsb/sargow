import {
  AlertCircle, Bookmark, Check, ChevronLeft, ChevronRight, LoaderCircle, type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { ApiError, segment } from './api';
import { useData, useResource } from './data';
import type { Bookmark as BookmarkRecord, Localized, Page } from './types';
import mark from '../../admin/public/favicon.svg?url';

export function Brand() {
  return <Link className="brand" to="/" aria-label="Sargow home">
    <img src={mark} width="40" height="40" alt="" />
    <span><strong>SARGOW</strong><small>Study space</small></span>
  </Link>;
}

export function PageHeading({ title, subtitle, action, back }: {
  title: string; subtitle?: string; action?: ReactNode; back?: { label: string; to: string };
}) {
  return <header className="page-heading">
    <div>
      {back && <Link className="back-link" to={back.to}><ChevronLeft size={16} />{back.label}</Link>}
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {action}
  </header>;
}

export function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return <div className="section-heading"><h2>{title}</h2>{action}</div>;
}

export function IconTile({ icon: Icon, tone = 'blue' }: { icon: LucideIcon; tone?: string }) {
  return <span className={`icon-tile tone-${tone}`}><Icon size={21} strokeWidth={1.9} aria-hidden /></span>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="state loading" role="status"><LoaderCircle size={20} className="spin" aria-hidden />{label}</div>;
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const consent = error instanceof ApiError && error.code === 'PARENTAL_CONSENT_REQUIRED';
  return <div className="state error" role="alert">
    <AlertCircle size={20} aria-hidden />
    <div>{error instanceof Error ? error.message : 'Something went wrong.'}
      {consent && <p><Link to="/family">Open family settings</Link></p>}
    </div>
    {retry && <button type="button" className="button secondary compact" onClick={retry}>Try again</button>}
  </div>;
}

export function Empty({ icon: Icon, title, detail, action }: {
  icon?: LucideIcon; title: string; detail?: string; action?: ReactNode;
}) {
  return <div className="state empty">
    {Icon && <IconTile icon={Icon} />}
    <strong>{title}</strong>
    {detail && <p>{detail}</p>}
    {action}
  </div>;
}

export function SignInPrompt({ icon, title, detail }: { icon?: LucideIcon; title: string; detail?: string }) {
  const { pathname, search } = useLocation();
  return <Empty icon={icon} title={title} detail={detail}
    action={<Link className="button" to="/sign-in" state={{ next: `${pathname}${search}` }}>Sign in</Link>} />;
}

export function PendingState({ result, label }: {
  result: { isPending: boolean; error: unknown; refetch: () => unknown }; label?: string;
}) {
  if (result.isPending) return <Loading label={label} />;
  if (result.error) return <ErrorState error={result.error} retry={() => { void result.refetch(); }} />;
  return null;
}

export function Pagination({ meta, onPage }: { meta: Page<unknown>['meta']; onPage: (page: number) => void }) {
  if (meta.totalPages < 2) return null;
  return <nav className="pagination" aria-label="Results pages">
    <button className="button secondary compact" type="button" disabled={meta.page <= 1}
      onClick={() => onPage(meta.page - 1)} aria-label="Previous page"><ChevronLeft size={19} /></button>
    <span>Page {meta.page} of {meta.totalPages}</span>
    <button className="button secondary compact" type="button" disabled={meta.page >= meta.totalPages}
      onClick={() => onPage(meta.page + 1)} aria-label="Next page"><ChevronRight size={19} /></button>
  </nav>;
}

export function FilterGroup<T extends string>({ items, value, onChange, label }: {
  items: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; label: string;
}) {
  return <div className="filters" role="group" aria-label={label}>
    {items.map(([key, title]) => <button type="button" aria-pressed={value === key} key={key}
      className={value === key ? 'selected' : ''} onClick={() => onChange(key)}>{title}</button>)}
  </div>;
}

export function BookmarkButton({ id, type, title, meta }: {
  id: string; type: string; title: Localized; meta?: BookmarkRecord['meta'];
}) {
  const { api } = useData();
  const queries = useQueryClient();
  const bookmarks = useResource<BookmarkRecord[]>('/users/me/bookmarks');
  const saved = bookmarks.data?.find((row) => row.entityId === id && row.entityType.toUpperCase() === type);
  const toggle = useMutation({
    mutationFn: () => saved
      ? api.request(`/users/me/bookmarks/${segment(saved.id)}`, { method: 'DELETE' })
      : api.request('/users/me/bookmarks', {
        method: 'POST', body: { entityType: type, entityId: id, title: typeof title === 'string' ? { en: title } : title ?? undefined, meta },
      }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/users/me/bookmarks'] }),
  });
  return <div className="bookmark-action">
    <button className="button secondary" type="button" aria-pressed={Boolean(saved)} disabled={!bookmarks.data || toggle.isPending}
      onClick={() => toggle.mutate()}>{saved ? <Check size={17} /> : <Bookmark size={17} />}{saved ? 'Saved' : 'Save'}</button>
    {(toggle.error || bookmarks.error) && <span className="field-error" role="alert">{(toggle.error ?? bookmarks.error)?.message}</span>}
  </div>;
}

export function titleCase(raw: string) {
  return raw.toLowerCase().replace(/_/g, ' ').replace(/(^| )\w/g, (character) => character.toUpperCase());
}

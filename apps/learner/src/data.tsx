import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { segment } from './api';
import type { LearnerApi } from './api';
import type { LastChapter, Locale, Localized, Profile } from './types';

const DataContext = createContext<{ api: LearnerApi; preview: boolean } | null>(null);

export function DataProvider({ api, preview, children }: { api: LearnerApi; preview: boolean; children: ReactNode }) {
  return <DataContext.Provider value={{ api, preview }}>{children}</DataContext.Provider>;
}

export function useData() {
  const data = useContext(DataContext);
  if (!data) throw new Error('Learner data provider is missing.');
  return data;
}

export function useResource<T>(path: string, enabled = true) {
  const { api } = useData();
  return useQuery({
    queryKey: [path.split('?')[0], path],
    queryFn: ({ signal }) => api.request<T>(path, { signal }),
    enabled,
  });
}

export function useProfile() {
  return useResource<Profile>('/users/me');
}

export function refreshPracticeProgress(queries: QueryClient) {
  for (const endpoint of ['/progress', '/progress/badges', '/home', '/me/today', '/me/partner', '/me/mistakes', '/me/coach', '/me/garden', '/leaderboard', '/leagues/me', '/battles', '/me/certificates', '/referrals/me']) {
    void queries.invalidateQueries({ queryKey: [endpoint] });
  }
}

export function useCopy() {
  const { data } = useProfile();
  const locale: Locale = (data?.preference?.preferMalayalam ?? (data?.locale === 'ml')) ? 'ml' : 'en';
  return (value?: Localized, fallback?: string) => copy(value, locale, fallback);
}

export function copy(value?: Localized, locale: Locale = 'en', fallback = ''): string {
  return typeof value === 'string' ? value : value?.[locale] || value?.en || value?.ml || fallback;
}

export const IST = 'Asia/Kolkata';

export function dayKey(value: string | number | Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}

export function dateLabel(value: string | number | Date, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...options }).format(date);
}

export function dateTime(value: string | Date) {
  return `${dateLabel(value, { dateStyle: 'medium', timeStyle: 'short' })} IST`;
}

export function rupees(paise: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100);
}

export function readChapter(id: string): LastChapter | null {
  try {
    const storage = id === 'preview' ? sessionStorage : localStorage;
    const value = JSON.parse(storage.getItem(`sargow.learner.chapter.${id}`) ?? 'null') as LastChapter | null;
    return typeof value?.id === 'string' && typeof value.track === 'string' ? value : null;
  } catch {
    return null;
  }
}

export function rememberChapter(id: string, chapter: LastChapter) {
  try {
    const storage = id === 'preview' ? sessionStorage : localStorage;
    storage.setItem(`sargow.learner.chapter.${id}`, JSON.stringify(chapter));
  } catch {
    // Continue learning is optional when storage is disabled.
  }
}

export function secureUrl(raw?: string | null) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function learningPath(route?: string | null) {
  const quiz = /^\/quiz\/([\w-]+)$/.exec(route ?? '');
  if (quiz) return `/practice/quiz/${segment(quiz[1])}`;
  const chapter = /^\/chapter\/([\w.-]+)\/([\w-]+)$/.exec(route ?? '');
  return chapter ? `/chapter/${segment(chapter[1])}/${segment(chapter[2])}` : null;
}

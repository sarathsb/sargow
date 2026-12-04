import { api } from '@/lib/api';

export type CardKind = 'FLASH' | 'ANSWER' | 'VIVA';
type Text = { en?: string; ml?: string };

export type Card = {
  id: string;
  front: Text;
  back: Text;
  marks: number | null;
  imageUrl: string | null;
  status: 'DRAFT' | 'PUBLISHED';
};

export type NewCard = { front: Text; back: Text; marks?: number };

// Platform-wide content, so no organisation header is sent.
const opts = { skipOrgHeader: true } as const;
const base = '/admin/revision-cards';

export const listCards = (topicId: string, kind: CardKind) =>
  api<Card[]>(`${base}?topicId=${topicId}&kind=${kind}`, {}, opts);

export const addCards = (body: { topicId: string; kind: CardKind; published: boolean; cards: NewCard[] }) =>
  api<{ added: number }>(base, { method: 'POST', body: JSON.stringify(body) }, opts);

export const publishCard = (id: string, published: boolean) =>
  api(`${base}/${id}`, { method: 'PATCH', body: JSON.stringify({ published }) }, opts);

export const deleteCard = (id: string) => api(`${base}/${id}`, { method: 'DELETE' }, opts);

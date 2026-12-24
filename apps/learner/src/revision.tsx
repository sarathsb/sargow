import { useState } from 'react';
import { CalendarDays, Layers, RotateCcw } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateLabel, secureUrl, useCopy, useData, useResource } from './data';
import { PrepSignIn, PrepTrackPicker, usePrepTrack } from './prep-track';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { Empty, ErrorState, FilterGroup, IconTile, PageHeading, PendingState } from './ui';

const kinds = [['FLASH', 'Flashcards'], ['ANSWER', 'Answer writing'], ['VIVA', 'Viva'], ['due', 'Due for review']] as const;
type CardKind = typeof kinds[number][0];
interface Deck { topicId: string; name: Localized; subjectName: Localized; count: number; }
interface RevisionCard { id: string; front: Localized; back: Localized; marks: number | null; imageUrl: string | null; due: boolean; }

export function Revision() {
  const { preview } = useData();
  const [params, setParams] = useSearchParams();
  const trackSlug = (params.get('trackSlug') ?? '').slice(0, 120);
  const topicId = params.get('topicId') ?? '';
  const kind = kinds.find(([value]) => value === params.get('kind'))?.[0] ?? 'FLASH';
  const due = kind === 'due';
  const track = usePrepTrack(trackSlug, !preview && !due);
  const copy = useCopy();
  const topic = track.data?.subjects.flatMap((subject) => subject.topics).find((item) => item.id === topicId);
  const decks = useResource<Deck[]>(withQuery('/revision-cards/decks', { trackSlug, kind }), !preview && !due && Boolean(track.data) && !topicId);
  const heading = topic ? copy(topic.name, 'Chapter deck') : 'Revision cards';

  return <>
    <PageHeading title={heading} subtitle="Recall the answer, check it, and schedule the card for another review."
      action={trackSlug && <Link className="button secondary" to={withQuery('/exam-prep', { trackSlug })}>Exam prep</Link>} />
    {preview ? <PrepSignIn detail="Sign in to use published decks and synchronise your review schedule." /> : <div className="stack">
      <FilterGroup items={kinds} value={kind} label="Revision formats" onChange={(next: CardKind) => setParams({
        ...(trackSlug ? { trackSlug } : {}), ...(topicId ? { topicId } : {}), kind: next,
      })} />
      {due ? <ReviewDeck key="due" path="/revision-cards/due" kind={kind} /> : <>
        <PrepTrackPicker slug={trackSlug} track={track.data} onChoose={(slug) => setParams(slug ? { trackSlug: slug, kind } : { kind })} />
        {trackSlug && <PendingState result={track} />}
        {track.data && (topicId ? <>
          <div><Link className="text-link" to={withQuery('/revision', { trackSlug, kind })}>All {kinds.find(([value]) => value === kind)?.[1].toLowerCase()} decks</Link></div>
          {topic ? <ReviewDeck key={`${topicId}/${kind}`} path={withQuery('/revision-cards', { topicId, kind })} kind={kind} /> : <Empty title="Chapter unavailable in this course" />}
        </> : <>
          <PendingState result={decks} />
          {decks.data && (decks.data.length ? <div className="card list">
            {decks.data.map((deck) => <Link className="list-row" key={deck.topicId} to={withQuery('/revision', { trackSlug, kind, topicId: deck.topicId })}>
              <IconTile icon={Layers} tone="purple" /><div><strong>{copy(deck.name)}</strong><small>{copy(deck.subjectName)}</small></div>
              <span className="tag push">{deck.count} {deck.count === 1 ? 'card' : 'cards'}</span>
            </Link>)}
          </div> : <Empty icon={Layers} title="No decks in this format yet" />)}
        </>)}
        {!trackSlug && <Empty icon={Layers} title="Choose a course to find revision decks" />}
      </>}
    </div>}
  </>;
}

function ReviewDeck({ path, kind }: { path: string; kind: CardKind }) {
  const deck = useResource<RevisionCard[]>(path);
  return <>
    <PendingState result={deck} />
    {deck.data && <ReviewSession initialCards={deck.data} kind={kind} />}
  </>;
}

function ReviewSession({ initialCards, kind }: { initialCards: RevisionCard[]; kind: CardKind }) {
  const [cards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const card = cards[index];
  if (card) return <CardReview key={card.id} card={card} kind={kind} position={index + 1} total={cards.length}
    onNext={() => setIndex((previous) => previous + 1)} />;
  if (index) return <Empty icon={Layers} title="Review complete" detail={`${index} ${index === 1 ? 'card' : 'cards'} reviewed.`} />;
  return <Empty icon={CalendarDays} title={kind === 'due' ? 'No cards due today' : 'No cards published for this chapter yet'} />;
}

function CardReview({ card, kind, position, total, onNext }: {
  card: RevisionCard; kind: CardKind; position: number; total: number; onNext: () => void;
}) {
  const { api } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const [revealed, setRevealed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const image = secureUrl(card.imageUrl);
  const review = useMutation({
    mutationFn: (known: boolean) => api.request<{ nextDueOn: string }>(`/revision-cards/${segment(card.id)}/review`, { method: 'POST', body: { known } }),
    onSuccess: () => {
      queries.setQueriesData<RevisionCard[]>({ queryKey: ['/revision-cards/due'] }, (cards) => cards?.filter((item) => item.id !== card.id));
      void queries.invalidateQueries({ queryKey: ['/revision-cards'], refetchType: 'inactive' });
      void queries.invalidateQueries({ queryKey: ['/revision-cards/due'], refetchType: 'inactive' });
    },
  });

  return <article className="card block">
    <p className="muted">Card {position} of {total}{card.marks == null ? '' : ` · ${card.marks} ${card.marks === 1 ? 'mark' : 'marks'}`}</p>
    {image && (imageFailed ? <p className="muted">The card image could not be loaded.</p> : <img className="revision-card-image" src={image} alt="Diagram for this revision question" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />)}
    <RichText value={copy(card.front)} />
    {kind === 'ANSWER' && !revealed && <p className="muted">Write your response, then compare it with the answer.</p>}
    {!revealed ? <div><button type="button" className="button" onClick={() => setRevealed(true)}>Show answer</button></div> : <>
      <div className="notice"><RichText value={copy(card.back)} /></div>
      {review.error && <ErrorState error={review.error} />}
      {review.data ? <div className="button-row">
        <p className="muted" role="status">Next review on {dateLabel(review.data.nextDueOn)}.</p>
        <button type="button" className="button" onClick={onNext}>{position === total ? 'Finish review' : 'Next card'}</button>
      </div> : <div className="button-row">
        <button type="button" className="button secondary" disabled={review.isPending} onClick={() => review.mutate(false)}><RotateCcw size={17} />Review again</button>
        <button type="button" className="button" disabled={review.isPending} onClick={() => review.mutate(true)}>Got it</button>
      </div>}
    </>}
  </article>;
}

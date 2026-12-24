import { useState, type FormEvent } from 'react';
import { BookOpen, FlaskConical, History, Image as PictureIcon, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, segment, withQuery } from './api';
import { dateLabel, secureUrl, useData, useResource } from './data';
import { Empty, FilterGroup, IconTile, PageHeading, PendingState } from './ui';

const tabs = [
  ['history', 'On this day'], ['compounds', 'Chemical compounds'], ['books', 'Book finder'], ['picture', 'Science picture'],
] as const;
const base = '/tools/lookups';
const compoundName = /^[a-z0-9][a-z0-9 ,()'-]{1,79}$/i;

export function ReferenceLookups() {
  const { preview } = useData();
  const [params, setParams] = useSearchParams();
  const view = tabs.find(([id]) => id === params.get('view'))?.[0] ?? 'history';
  return <>
    <PageHeading title="Reference lookups" back={{ label: 'Study tools', to: '/tools' }} />
    {preview ? <Empty icon={BookOpen} title="Sign in to use reference lookups"
      action={<Link className="button" to="/sign-in" state={{ next: withQuery(base, { view }) }}>Sign in</Link>} /> : <>
      <FilterGroup items={tabs} value={view} onChange={(value) => setParams({ view: value })} label="Reference lookup" />
      {view === 'history' && <OnThisDay />}
      {(view === 'compounds' || view === 'books') && <SearchLookup key={view} kind={view} />}
      {view === 'picture' && <SciencePicture />}
    </>}
  </>;
}

interface HistoryEvent { year: number; text: string }

function OnThisDay() {
  const result = useResource<HistoryEvent[]>('/lookups/on-this-day');
  const monthDay = dateLabel(new Date(), { month: 'long', day: 'numeric' });
  return <section aria-label={`On this day, ${monthDay}`}>
    <PendingState result={result} label="Loading historical events…" />
    {result.data && (result.data.length ? <>
      <div className="card list">{result.data.map(({ year, text }) => <article className="list-row" key={`${year}-${text}`}>
        <span className="tag">{year < 0 ? `${-year} BCE` : year}</span><span>{text}</span>
      </article>)}</div>
      <p className="muted"><a className="text-link" href="https://en.wikipedia.org/wiki/Wikipedia:On_this_day" target="_blank" rel="noreferrer">Wikipedia</a> · <a className="text-link" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></p>
    </> : <Empty icon={History} title="No historical events are available for today" />)}
  </section>;
}

interface Compound { formula: string; weight: number | string | null; iupacName: string | null }
interface Book { title: string; author: string | null; year: number | null }

function SearchLookup({ kind }: { kind: 'compounds' | 'books' }) {
  const compounds = kind === 'compounds';
  const [input, setInput] = useState('');
  const [term, setTerm] = useState('');
  const [invalid, setInvalid] = useState(false);
  const result = useResource<Compound | Book[]>(compounds ? `/lookups/compounds/${segment(term)}` : withQuery('/lookups/books', { q: term }), Boolean(term));
  const missing = result.error instanceof ApiError && result.error.status === 404;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = input.trim();
    if (compounds ? !compoundName.test(value) : value.length < 2 || value.length > 80) {
      setInvalid(true);
      setTerm('');
      return;
    }
    setInvalid(false);
    if (value === term) void result.refetch();
    else setTerm(value);
  }

  return <section aria-label={compounds ? 'Chemical compounds' : 'Book finder'}>
    <form className="search-page-form" role="search" onSubmit={submit}>
      <input type="search" name="term" aria-label={compounds ? 'Compound name in English' : 'Title or author'} maxLength={80}
        placeholder={compounds ? 'Compound name in English' : 'Title or author'} aria-invalid={invalid}
        aria-describedby={invalid ? 'reference-search-error' : undefined} value={input} required
        onChange={(event) => { setInput(event.currentTarget.value); setInvalid(false); }} />
      <button className="button" type="submit" disabled={Boolean(term) && result.isFetching}><Search size={17} />Search</button>
    </form>
    {invalid && <p id="reference-search-error" className="field-error" role="alert">{compounds ? 'Enter a compound name in English with at least two characters.' : 'Enter at least two characters from the title or author.'}</p>}
    {term && (missing ? <Empty title={`No compound found for “${term}”`} detail="Check the spelling and try again." /> : <PendingState result={result} />)}
    {result.data && (Array.isArray(result.data) ? <BookResults books={result.data} term={term} /> : <CompoundResult result={result.data} term={term} />)}
  </section>;
}

function BookResults({ books, term }: { books: Book[]; term: string }) {
  if (!books.length) return <Empty icon={BookOpen} title={`No books found for “${term}”`} detail="Try a different title or the author's name." />;
  return <>
    <div className="card list">{books.map((book, index) => {
      const details = [book.author, book.year].filter(Boolean).join(' · ');
      return <article className="list-row" key={index}><IconTile icon={BookOpen} tone="teal" />
        <div><strong>{book.title}</strong>{details && <small>{details}</small>}</div>
      </article>;
    })}</div>
    <a className="text-link" href={withQuery('https://openlibrary.org/search', { q: term })} target="_blank" rel="noreferrer">Open Library</a>
  </>;
}

function CompoundResult({ result, term }: { result: Compound; term: string }) {
  return <article className="card block">
    <div className="button-row"><IconTile icon={FlaskConical} tone="teal" /><h2>{term}</h2></div>
    <dl className="clean-list">
      <div><dt>Molecular formula</dt><dd><strong>{result.formula}</strong></dd></div>
      {result.weight != null && <div><dt>Molecular mass</dt><dd><strong>{result.weight} Da</strong></dd></div>}
      {result.iupacName && <div><dt>IUPAC name</dt><dd><strong>{result.iupacName}</strong></dd></div>}
    </dl>
    <a className="text-link" href={`https://pubchem.ncbi.nlm.nih.gov/compound/${segment(term)}`} target="_blank" rel="noreferrer">PubChem</a>
  </article>;
}

interface ScienceImage { title: string; explanation: string; imageUrl: string }

function SciencePicture() {
  const result = useResource<ScienceImage | null>('/lookups/science-picture');
  const source = secureUrl(result.data?.imageUrl);
  return <section aria-label="Science picture">
    <PendingState result={result} label="Loading the science picture…" />
    {result.data === null && <Empty icon={PictureIcon} title="No science picture is available for today" />}
    {result.data && <article className="card block">
      <h2>{result.data.title || 'Science picture of the day'}</h2>
      {source ? <LookupImage key={source} source={source} title={result.data.title} /> : <p className="muted">This image is unavailable.</p>}
      {result.data.explanation && <p className="preline">{result.data.explanation}</p>}
      <a className="text-link" href="https://apod.nasa.gov/" target="_blank" rel="noreferrer">NASA Astronomy Picture of the Day</a>
    </article>}
  </section>;
}

function LookupImage({ source, title }: { source: string; title: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p className="muted" role="status">This image could not be loaded.</p>
    : <img src={source} alt={title || 'NASA science picture of the day'} className="reference-picture" loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

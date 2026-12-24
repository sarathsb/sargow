import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { segment } from './api';
import { makeSum, randomDice } from './arcade-logic';
import { dayKey, useData, useResource } from './data';
import { DictionaryResult, type DictionaryEntry } from './learner-support';
import { ageOn, convert, findElements, formulas, gradeFor, unitGroups, wordFor } from './tool-data';
import { Empty, PageHeading, PendingState, SignInPrompt } from './ui';

const tools: Record<string, { title: string; subtitle?: string; view: () => ReactNode }> = {
  word: { title: 'Word of the day', view: WordOfTheDay },
  elements: { title: 'Periodic table', view: Elements },
  formulas: { title: 'Formula finder', view: Formulas },
  units: { title: 'Unit converter', view: Units },
  percentage: { title: 'Percentage and grade', subtitle: 'Grade bands are a guide. Check your board’s own rules.', view: Percentage },
  age: { title: 'Age on a date', subtitle: 'Limits and relaxations differ by post and category. Check the official notification.', view: Age },
  drill: { title: 'Mental maths drill', view: Drill },
};

export function OfflineTool() {
  const { tool = '' } = useParams();
  const found = Object.hasOwn(tools, tool) ? tools[tool] : null;
  if (!found) return <Empty title="Tool unavailable" action={<Link className="button" to="/tools">Study tools</Link>} />;
  const View = found.view;
  return <>
    <PageHeading title={found.title} subtitle={found.subtitle} back={{ label: 'Study tools', to: '/tools' }} />
    <View />
  </>;
}

function WordOfTheDay() {
  const { preview } = useData();
  const word = wordFor(dayKey());
  const entry = useResource<DictionaryEntry>(`/dictionary/${segment(word)}`, !preview);
  if (entry.data) return <DictionaryResult entry={entry.data} />;
  return <>
    <section className="card block"><h2 className="tool-result">{word}</h2></section>
    {preview ? <SignInPrompt title="Sign in to see what it means" /> : <PendingState result={entry} label="Looking up the meaning…" />}
  </>;
}

function Elements() {
  const [query, setQuery] = useState('');
  const found = findElements(query);
  return <>
    <label className="field filter-field"><span>Name, symbol or number</span><input type="search" value={query} maxLength={30} onChange={(event) => setQuery(event.target.value)} /></label>
    {found.length ? <div className="element-grid">{found.map((item) => <article className="card" key={item.number}>
      <small>{item.number}</small><strong>{item.symbol}</strong><span>{item.name}</span>
      <small>Mass {item.mass}{item.valency && ` · Valency ${item.valency}`}</small>
    </article>)}</div> : <Empty title="No element matches" />}
  </>;
}

function Formulas() {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const found = formulas.filter(([subject, name]) => `${subject} ${name}`.toLowerCase().includes(term));
  return <>
    <label className="field filter-field"><span>Search by subject or name</span><input type="search" value={query} maxLength={60} onChange={(event) => setQuery(event.target.value)} /></label>
    {found.length ? <div className="card list">{found.map(([subject, name, formula]) => <div className="list-row" key={`${subject}/${name}`}>
      <div><strong>{formula}</strong><small>{name}</small></div><span className="tag push">{subject}</span></div>)}</div> : <Empty title="No formula matches" />}
  </>;
}

function Units() {
  const [group, setGroup] = useState('Length');
  const [from, setFrom] = useState('kilometre');
  const [to, setTo] = useState('metre');
  const [value, setValue] = useState('1');
  const units = Object.keys(unitGroups[group]);
  const amount = value.trim() ? Number(value) : NaN;
  const pick = (label: string, current: string, items: string[], change: (next: string) => void) => <label className="field"><span>{label}</span>
    <select value={current} onChange={(event) => change(event.target.value)}>{items.map((item) => <option key={item}>{item}</option>)}</select></label>;
  return <section className="card block">
    <div className="care-grid">
      {pick('Measure', group, Object.keys(unitGroups), (next) => {
        const [first, second] = Object.keys(unitGroups[next]);
        setGroup(next); setFrom(first); setTo(second);
      })}
      <label className="field"><span>Value</span><input type="number" step="any" value={value} onChange={(event) => setValue(event.target.value)} /></label>
      {pick('From', from, units, setFrom)}
      {pick('To', to, units, setTo)}
    </div>
    <p className="tool-result" role="status">{Number.isFinite(amount) ? `${Number(convert(amount, group, from, to).toFixed(6)).toLocaleString('en-IN', { maximumFractionDigits: 6 })} ${to}` : 'Enter a value'}</p>
  </section>;
}

function Percentage() {
  const [got, setGot] = useState('');
  const [total, setTotal] = useState('');
  const marks = Number(got);
  const all = Number(total);
  const valid = got !== '' && all > 0 && marks >= 0 && marks <= all;
  const percent = marks * 100 / all;
  return <section className="card block">
    <div className="care-grid">
      <label className="field"><span>Marks obtained</span><input type="number" min={0} step="any" value={got} onChange={(event) => setGot(event.target.value)} /></label>
      <label className="field"><span>Total marks</span><input type="number" min={0} step="any" value={total} onChange={(event) => setTotal(event.target.value)} /></label>
    </div>
    <p className="tool-result" role="status">{valid ? `${percent.toFixed(2)}% · ${gradeFor(percent)}` : got && total ? 'Marks must be between 0 and the total.' : 'Enter both marks'}</p>
  </section>;
}

function Age() {
  const [born, setBorn] = useState('');
  const [on, setOn] = useState(`${dayKey().slice(0, 4)}-01-01`);
  const age = born && on && born <= on ? ageOn(born, on) : null;
  return <section className="card block">
    <div className="care-grid">
      <label className="field"><span>Date of birth</span><input type="date" min="1950-01-01" value={born} onChange={(event) => setBorn(event.target.value)} /></label>
      <label className="field"><span>Age as on (from the notice)</span><input type="date" max="2100-12-31" value={on} onChange={(event) => setOn(event.target.value)} /></label>
    </div>
    <p className="tool-result" role="status">{age ? `${age.years} years, ${age.months} months, ${age.days} days` : born && on ? 'The date of birth is after the notice date.' : 'Choose both dates'}</p>
  </section>;
}

const drillLength = 10;

function Drill() {
  const [sum, setSum] = useState(() => makeSum(randomDice));
  const [given, setGiven] = useState('');
  const [score, setScore] = useState({ done: 0, right: 0, last: '' });
  const [started, setStarted] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  function answer(event: FormEvent) {
    event.preventDefault();
    const right = Number(given) === sum.answer;
    if (score.done + 1 === drillLength) setSeconds(Math.round((Date.now() - started) / 1000));
    setScore({ done: score.done + 1, right: score.right + Number(right), last: right ? 'Correct' : `${sum.text} = ${sum.answer}` });
    setSum(makeSum(randomDice));
    setGiven('');
  }
  if (score.done === drillLength) return <section className="card block">
    <p className="tool-result" role="status">{score.right} / {drillLength}</p>
    <p className="muted">Time: {seconds} seconds · Last answer: {score.last}</p>
    <div><button className="button" type="button" onClick={() => { setScore({ done: 0, right: 0, last: '' }); setStarted(Date.now()); }}>Play again</button></div>
  </section>;
  return <form className="card form-card" onSubmit={answer}>
    <p className="muted">{score.done + 1} of {drillLength}</p>
    <label className="field filter-field"><span className="tool-result">{sum.text} = ?</span>
      <input autoFocus required inputMode="numeric" pattern="[0-9]{1,6}" maxLength={6} autoComplete="off" value={given} onChange={(event) => setGiven(event.target.value)} /></label>
    <div><button className="button">Next</button></div>
    <p role="status">{score.last}</p>
  </form>;
}

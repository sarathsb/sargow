import { useState } from 'react';
import { CalendarClock, Lightbulb, Plus, Trash2 } from 'lucide-react';
import { dayNumber } from './arcade-logic';
import { dateLabel, dayKey, useCopy, useProfile, useResource } from './data';
import { readDevice, writeDevice } from './device-store';
import type { Localized } from './types';
import { SectionHeading } from './ui';

/** Nothing is shown when no fact is published or the call fails: it is an extra, never an error screen. */
export function FactOfTheDay() {
  const copy = useCopy();
  const { data: fact } = useResource<{ text: Localized; category?: string | null } | null>('/gk/today');
  const text = copy(fact?.text);
  if (!text) return null;
  return <section className="card block" aria-labelledby="fact-heading">
    <h2 id="fact-heading"><Lightbulb size={18} aria-hidden /> Fact of the day</h2>
    <p>{text}</p>
    {fact?.category && <span className="tag">{fact.category}</span>}
  </section>;
}

export interface ExamGoal { name: string; date: string }

export function countdownText(goal: ExamGoal, today: string) {
  const days = dayNumber(goal.date) - dayNumber(today);
  const name = goal.name || 'Your exam';
  if (days < 0) return `${name} is over`;
  if (days === 0) return `${name} is today. All the best!`;
  return days === 1 ? `${name} is tomorrow` : `${days} days to ${goal.name || 'your exam'}`;
}

export function ExamCountdown() {
  const { data } = useProfile();
  return data ? <Countdown owner={data.id} key={data.id} /> : null;
}

function Countdown({ owner }: { owner: string }) {
  const [goals, setGoals] = useState(() => readDevice<ExamGoal[]>(owner, 'exams', []));
  const [adding, setAdding] = useState(false);
  const today = dayKey();
  function store(next: ExamGoal[]) {
    const sorted = next.sort((a, b) => a.date.localeCompare(b.date));
    setGoals(sorted);
    writeDevice(owner, 'exams', sorted);
  }
  return <section className="card block" aria-label="Exam countdown">
    <SectionHeading title="Exam countdown" action={!adding && <button type="button" className="button secondary compact" aria-label="Add exam" onClick={() => setAdding(true)}><Plus size={16} />Add</button>} />
    {goals.length > 0 && <ul className="clean-list">{goals.map((goal) => <li className="countdown-row" key={`${goal.date}/${goal.name}`}>
      <CalendarClock size={18} aria-hidden />
      <div><strong>{countdownText(goal, today)}</strong><small className="muted">{dateLabel(`${goal.date}T00:00:00+05:30`)}</small></div>
      <button type="button" className="icon-button push" aria-label={`Remove ${goal.name || 'exam'}`} onClick={() => store(goals.filter((row) => row !== goal))}><Trash2 size={16} /></button>
    </li>)}</ul>}
    {!goals.length && !adding && <p className="muted">Add an exam to see the days left. It stays in this browser.</p>}
    {adding && <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const goal = { name: String(fields.get('name')).trim(), date: String(fields.get('date')) };
      store([...goals.filter((row) => row.name !== goal.name || row.date !== goal.date), goal]);
      setAdding(false);
    }}>
      <label className="field"><span>Which exam?</span><input name="name" maxLength={40} placeholder="SSLC, PSC, NEET" autoComplete="off" /></label>
      <label className="field"><span>Exam date</span><input name="date" type="date" required min={today} /></label>
      <div className="button-row"><button className="button">Save</button>
        <button className="button secondary" type="button" onClick={() => setAdding(false)}>Cancel</button></div>
    </form>}
  </section>;
}

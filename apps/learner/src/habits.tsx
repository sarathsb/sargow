import { useState, type FormEvent } from 'react';
import { NotebookPen, Shield } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useCopy, useData, useResource } from './data';
import { Empty, ErrorState, IconTile, PageHeading, PendingState } from './ui';

export const partners = {
  PENCHO: { symbol: '✏️', en: 'Pencho the Pencil', ml: 'പെൻചോ പെൻസിൽ' },
  DEEPU: { symbol: '🪔', en: 'Deepu the Lamp', ml: 'ദീപു വിളക്ക്' },
  VEZHU: { symbol: '🐦', en: 'Vezhu the Hornbill', ml: 'വേഴാമ്പൽ വേഴു' },
  KIRAN: { symbol: '🪁', en: 'Kiran the Kite', ml: 'കിരൺ പട്ടം' },
};
const triggers: Record<string, { en: string; ml: string }> = {
  AFTER_SCHOOL: { en: 'After school', ml: 'സ്കൂൾ കഴിഞ്ഞ്' },
  AFTER_TUITION: { en: 'After tuition', ml: 'ട്യൂഷൻ കഴിഞ്ഞ്' },
  AFTER_TEA: { en: 'After my evening snack', ml: 'വൈകുന്നേരത്തെ പലഹാരത്തിന് ശേഷം' },
  BEFORE_DINNER: { en: 'Before dinner', ml: 'അത്താഴത്തിന് മുമ്പ്' },
};
type Kind = keyof typeof partners;
type PromisePlan = { trigger: string; minutes: number };
interface PartnerView {
  partner: { kind: Kind; nickname: string; stage: number; nextStageAt: number | null } | null;
  kinds: Kind[];
  streak: number;
  longestStreak: number;
  shields: number;
  maxShields: number;
  shieldEveryDays: number;
  promise: PromisePlan | null;
  promiseTriggers: string[];
  promiseMinutes: number[];
}

export function useStudyPartner() {
  const { preview } = useData();
  return useResource<PartnerView>('/me/partner', !preview);
}

export function DiaryShortcut() {
  const { preview } = useData();
  if (preview) return null;
  return <section className="card block habits-card" aria-label="Daily diary">
    <div className="list-row"><IconTile icon={NotebookPen} tone="purple" /><div><strong>Daily diary</strong>
      <small>Reflect on what you learned today.</small></div>
      <Link to="/diary" className="button secondary push">Open diary</Link></div>
  </section>;
}

export function Partner() {
  const { preview } = useData();
  const result = useStudyPartner();
  return <>
    <PageHeading title="Study partner" subtitle="Choose a companion, grow your streak and make a Study Promise." />
    {preview ? <Empty title="Sign in to choose your study partner" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={result} />
      {result.data && <PartnerSettings data={result.data} />}
    </>}
  </>;
}

function PartnerSettings({ data }: { data: PartnerView }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const [kind, setKind] = useState<Kind | ''>(data.partner?.kind ?? '');
  const [nickname, setNickname] = useState(data.partner?.nickname ?? '');
  const [trigger, setTrigger] = useState(data.promise?.trigger ?? data.promiseTriggers[0] ?? '');
  const [minutes, setMinutes] = useState(data.promise?.minutes ?? data.promiseMinutes[0] ?? 0);
  const sync = (updated: PartnerView) => queries.setQueryData(['/me/partner', '/me/partner'], updated);
  const savePartner = useMutation({
    mutationFn: () => api.request<PartnerView>('/me/partner', { method: 'PUT', body: { kind, nickname } }),
    onSuccess: (updated) => { sync(updated); setNickname(updated.partner?.nickname ?? ''); },
  });
  const savePromise = useMutation({
    mutationFn: (remove: boolean) => api.request<PartnerView>('/me/promise', remove
      ? { method: 'DELETE' } : { method: 'PUT', body: { trigger, minutes } }),
    onSuccess: sync,
  });
  const submitPartner = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (kind && nickname.trim()) savePartner.mutate();
  };
  return <>
    <section className="card block"><IconTile icon={Shield} tone="blue" />
      <h2>{data.streak} day streak · {data.shields}/{data.maxShields} shields</h2>
      <p className="muted">Best streak is {data.longestStreak} days. Earn a shield every {data.shieldEveryDays} streak days. A shield covers one missed day.</p>
      {data.partner && <p>{data.partner.nickname} is at stage {data.partner.stage}.
        {data.partner.nextStageAt && ` The next stage unlocks at ${data.partner.nextStageAt} streak days.`}</p>}
    </section>
    <div className="two-column">
      <form className="card form-card" onSubmit={submitPartner}>
        <h2>Choose your partner</h2>
        <div className="filters" role="group" aria-label="Study partners">{data.kinds.map((key) => (
          <button key={key} type="button" className={kind === key ? 'selected' : ''} aria-pressed={kind === key} onClick={() => { setKind(key); savePartner.reset(); }}>
            <span aria-hidden>{partners[key]?.symbol} </span>{copy(partners[key], key)}
          </button>
        ))}</div>
        <label className="field"><span>Nickname</span><input value={nickname} onChange={(event) => { setNickname(event.target.value); savePartner.reset(); }} required maxLength={60} autoComplete="off" />
          <small className="muted">Use 1 to 12 letters. English and Malayalam are supported.</small></label>
        {savePartner.error && <ErrorState error={savePartner.error} />}
        {savePartner.isSuccess && <p className="success-text" role="status">Study partner saved.</p>}
        <div><button className="button" disabled={!kind || savePartner.isPending}>Save partner</button></div>
      </form>
      <form className="card form-card" onSubmit={(event) => { event.preventDefault(); savePromise.mutate(false); }}>
        <h2>Study Promise</h2>
        <label className="field"><span>When I’ll study</span><select value={trigger} onChange={(event) => { setTrigger(event.target.value); savePromise.reset(); }}>
          {data.promiseTriggers.map((key) => <option value={key} key={key}>{copy(triggers[key], key)}</option>)}
        </select></label>
        <label className="field"><span>For how long</span><select value={minutes} onChange={(event) => { setMinutes(Number(event.target.value)); savePromise.reset(); }}>
          {data.promiseMinutes.map((value) => <option key={value} value={value}>{value} minutes</option>)}
        </select></label>
        {data.promise && <p>{copy(triggers[data.promise.trigger], data.promise.trigger)}, I study{data.partner ? ` with ${data.partner.nickname}` : ''} for {data.promise.minutes} minutes.</p>}
        {savePromise.error && <ErrorState error={savePromise.error} />}
        {savePromise.isSuccess && <p className="success-text" role="status">{data.promise ? 'Study Promise saved.' : 'Study Promise removed.'}</p>}
        <div className="button-row"><button className="button" disabled={!trigger || !minutes || savePromise.isPending}>Save promise</button>
          {data.promise && <button className="button secondary" type="button" disabled={savePromise.isPending} onClick={() => savePromise.mutate(true)}>Remove promise</button>}
        </div>
      </form>
    </div>
  </>;
}

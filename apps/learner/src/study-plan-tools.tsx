import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, Timer } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCopy, useData, useResource } from './data';
import type { Localized } from './types';
import { IconTile, PendingState } from './ui';

interface ChecklistSection { title: Localized; items: Localized[] }
const text = (en: string, ml: string) => ({ en, ml });
const defaultSections: ChecklistSection[] = [
  { title: text('The night before', 'തലേന്ന് രാത്രി'), items: [
    text('Pack your hall ticket, pens, pencil and ruler', 'ഹാൾ ടിക്കറ്റ്, പേന, പെൻസിൽ, സ്കെയിൽ എന്നിവ ബാഗിൽ വെക്കുക'),
    text('Review short notes', 'ചെറിയ നോട്ടുകൾ നോക്കുക'),
    text('Check the date, time and exam centre', 'തീയതി, സമയം, പരീക്ഷാ കേന്ദ്രം എന്നിവ ഉറപ്പാക്കുക'),
    text('Sleep 7 to 8 hours', '7 മുതൽ 8 മണിക്കൂർ ഉറങ്ങുക'),
  ] },
  { title: text('Exam morning', 'പരീക്ഷാ ദിവസം രാവിലെ'), items: [
    text('Eat breakfast', 'പ്രഭാതഭക്ഷണം കഴിക്കുക'),
    text('Bring your hall ticket and ID', 'ഹാൾ ടിക്കറ്റും ഐഡിയും കൊണ്ടുപോകുക'),
    text('Bring a transparent water bottle', 'സുതാര്യമായ വെള്ളക്കുപ്പി കൊണ്ടുപോകുക'),
    text('Reach the centre 30 minutes early', '30 മിനിറ്റ് മുൻപ് കേന്ദ്രത്തിൽ എത്തുക'),
  ] },
  { title: text('In the hall', 'പരീക്ഷാ ഹാളിൽ'), items: [
    text('Use the cool-off time to read the whole paper', 'കൂൾ ഓഫ് സമയത്ത് ചോദ്യപേപ്പർ മുഴുവൻ വായിക്കുക'),
    text('Start with what you know best', 'നന്നായി അറിയാവുന്നതിൽ നിന്ന് തുടങ്ങുക'),
    text('Match answer length to the marks', 'മാർക്കിന് അനുസരിച്ച് ഉത്തരത്തിന്റെ നീളം ക്രമീകരിക്കുക'),
    text('Keep 10 minutes at the end to check your answers', 'അവസാനം പരിശോധിക്കാൻ 10 മിനിറ്റ് മാറ്റിവെക്കുക'),
  ] },
];

export function ExamChecklist() {
  const { preview } = useData();
  const copy = useCopy();
  const result = useResource<{ sections: ChecklistSection[] | null; updatedAt: string | null }>('/me/exam-checklist', !preview);
  const sections = preview ? defaultSections : result.data ? result.data.sections ?? defaultSections : undefined;
  return <section className="card block plan-summary">
    <div className="button-row"><IconTile icon={ClipboardCheck} tone="teal" /><h2>Exam-day checklist</h2></div>
    {!preview && <PendingState result={result} />}
    {sections && <div className="plan-input-grid" key={result.data?.updatedAt ?? 'default'}>{sections.map((section, index) => <fieldset className="plan-fields" key={index}>
      <legend>{copy(section.title)}</legend>
      {section.items.map((item, itemIndex) => <label className="check-field" key={itemIndex}><input type="checkbox" />{copy(item)}</label>)}
    </fieldset>)}</div>}
  </section>;
}

const focusSeconds = 25 * 60;
export function FocusTimer() {
  const { api } = useData();
  const queries = useQueryClient();
  const [remaining, setRemaining] = useState(focusSeconds);
  const remainingRef = useRef(focusSeconds);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [missed, setMissed] = useState(false);
  const pendingSeconds = useRef(0);
  const { mutate: save } = useMutation({
    mutationFn: (seconds: number) => api.request('/me/study-time', { method: 'POST', body: { seconds } }),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['/me/today'] }),
    onError: () => setMissed(true),
  });

  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => {
      if (document.hidden) return;
      remainingRef.current -= 1;
      pendingSeconds.current += 1;
      setRemaining(remainingRef.current);
      if (pendingSeconds.current === 60 || remainingRef.current === 0) {
        save(pendingSeconds.current);
        pendingSeconds.current = 0;
      }
      if (remainingRef.current === 0) {
        window.clearInterval(tick);
        setRunning(false);
        setFinished(true);
      }
    }, 1_000);
    return () => window.clearInterval(tick);
  }, [running, save]);

  const clock = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  function reset() {
    setRunning(false);
    setFinished(false);
    remainingRef.current = focusSeconds;
    setRemaining(focusSeconds);
    const seconds = pendingSeconds.current;
    pendingSeconds.current = 0;
    if (seconds) save(seconds);
  }

  return <section className="card block plan-summary">
    <div className="button-row"><IconTile icon={Timer} /><h2>Focus timer</h2></div>
    <strong className="plan-clock" role="timer">{clock}</strong>
    <p className="muted">Study time counts while this tab is visible.</p>
    {finished && <p role="status">Focus session complete. Take a short break.</p>}
    {missed && <p role="status">Some focus time could not be saved.</p>}
    <div className="button-row">
      <button className="button" type="button" onClick={() => {
        if (!remaining) reset();
        setRunning(!running);
      }}>{running ? 'Pause' : remaining === focusSeconds || !remaining ? 'Start' : 'Resume'}</button>
      <button className="button secondary" type="button" onClick={reset} disabled={!running && remaining === focusSeconds}>Reset</button>
    </div>
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCare } from './care';
import { partners, useStudyPartner } from './habits';
import './study-companion.css';

const reminderInterval = 20 * 60 * 1000;
const breakLength = 20;
const sampleInterval = 1000;

function isStudying() {
  return document.visibilityState === 'visible' && document.hasFocus();
}

export function StudyCompanion() {
  const { care, save } = useCare();
  const { data } = useStudyPartner();
  const partner = data?.partner;
  const symbol = partner && partner.kind !== 'PENCHO' ? partners[partner.kind]?.symbol : null;
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [studyTime, setStudyTime] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(null);
  const active = seconds !== null && seconds > 0;
  const due = care.breaks && studyTime >= reminderInterval;
  const complete = seconds === 0 && !due;

  useEffect(() => {
    if (!care.breaks) {
      setStudyTime(0);
      return;
    }
    if (active || due) return;

    let lastSample = performance.now();
    let studying = isStudying();
    function sample() {
      const now = performance.now();
      const elapsed = now - lastSample;
      // Discard long gaps while the browser or device is suspended.
      if (studying && elapsed < 3 * sampleInterval) {
        setStudyTime((time) => Math.min(time + elapsed, reminderInterval));
      }
      lastSample = now;
      studying = isStudying();
    }
    const timer = window.setInterval(sample, sampleInterval);
    document.addEventListener('visibilitychange', sample);
    window.addEventListener('focus', sample);
    window.addEventListener('blur', sample);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sample);
      window.removeEventListener('focus', sample);
      window.removeEventListener('blur', sample);
    };
  }, [care.breaks, active, due]);

  useEffect(() => {
    if (!active) return;
    const end = Date.now() + breakLength * 1000;
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [active]);

  function closePanel() {
    setOpen(false);
    if (complete) setSeconds(null);
    toggle.current?.focus();
  }

  function startBreak() {
    setStudyTime(0);
    setSeconds(breakLength);
  }

  function endBreak() {
    setSeconds(null);
  }

  function skipReminder() {
    setStudyTime(0);
    setSeconds(null);
    closePanel();
  }

  const until = Math.ceil((reminderInterval - studyTime) / 1000);
  const nextReminder = `${Math.floor(until / 60)}:${String(until % 60).padStart(2, '0')}`;
  const status = due ? 'Eye break time' : active ? 'Break in progress' : complete ? 'Break complete' : 'Eye care';
  const heading = active ? 'Look into the distance' : due ? 'Time for an eye break' : complete ? 'Break complete' : '20–20–20 eye care';

  return <aside className="study-companion" aria-label="Study Partner" data-due={due} onKeyDown={(event) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      closePanel();
    }
  }}>
    <span className="study-companion-announcement" role="status">
      {due ? 'Study Partner says it’s time for a 20-second eye break.' : complete ? 'Eye break complete.' : ''}
    </span>
    <button ref={toggle} className="study-companion-toggle" type="button" aria-label="Study Partner" title="Study Partner"
      aria-expanded={open} aria-controls="study-companion-panel" onClick={() => open ? closePanel() : setOpen(true)}>
      <span className="study-companion-caption" aria-hidden="true">
        <strong>{partner?.nickname ?? 'Study Partner'}</strong>
        <small>{status}</small>
      </span>
      <span className="study-companion-avatar" aria-hidden="true">
        <span className="study-companion-character">
          {symbol ?? <span className="study-companion-pencil">
            <span className="study-companion-pencil-eyes" />
            <span className="study-companion-pencil-smile" />
          </span>}
        </span>
        {due && <span className="study-companion-alert"><Eye size={13} /></span>}
      </span>
    </button>
    <section id="study-companion-panel" className="study-companion-panel" aria-labelledby="study-companion-heading" hidden={!open}>
      <header className="study-companion-header">
        <div>
          <h2 id="study-companion-heading">{partner?.nickname ?? 'Study Partner'}</h2>
          {partner && <p>Study Partner</p>}
        </div>
        <button className="icon-button" type="button" aria-label="Close Study Partner" onClick={closePanel}><X size={20} /></button>
      </header>
      <div className="study-companion-care">
        <h3><Eye size={19} aria-hidden="true" />{heading}</h3>
        {!complete && <p>{active
          ? 'Look at something about 20 feet (6 metres) away.'
          : 'Every 20 minutes, look at something about 20 feet (6 metres) away for 20 seconds.'}</p>}
        {active && <>
          <p className="study-companion-countdown" role="timer">{seconds} seconds left</p>
          <progress value={breakLength - seconds} max={breakLength} aria-label="Eye break progress" />
        </>}
        <div className="button-row">
          <button type="button" className={active ? 'button secondary' : 'button'} onClick={active ? endBreak : complete ? closePanel : startBreak}>
            {active ? 'End break' : complete ? 'Resume studying' : 'Start 20-second break'}
          </button>
          {due && <button type="button" className="button secondary" onClick={skipReminder}>Skip</button>}
        </div>
      </div>
      {!active && <>
        <div className="study-companion-preferences">
          <label className="check-field">
            <input type="checkbox" checked={care.breaks} onChange={(event) => save({ ...care, breaks: event.target.checked })} />
            Eye break reminders
          </label>
          {care.breaks && !due && <p role="timer">Next reminder in {nextReminder} of study time</p>}
        </div>
        <footer className="study-companion-links">
          <Link className="text-link" to="/settings#sargow-care" onClick={closePanel}>Care settings</Link>
          <Link className="text-link" to="/partner" onClick={closePanel}>{partner ? 'Manage partner' : 'Choose a partner'}</Link>
        </footer>
      </>}
    </section>
  </aside>;
}

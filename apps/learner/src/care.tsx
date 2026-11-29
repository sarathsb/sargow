import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Eye } from 'lucide-react';
import { IST } from './data';
import { FilterGroup } from './ui';

const modes = [['off', 'Off'], ['evening', 'Evenings'], ['always', 'Always']] as const;
const sizes = [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']] as const;
type Care = { mode: typeof modes[number][0]; size: typeof sizes[number][0]; breaks: boolean };
const defaults: Care = { mode: 'off', size: 'normal', breaks: true };
const key = 'sargow.learner.care';
const CareContext = createContext({ care: defaults, save: (_value: Care) => {} });

function readCare(): Care {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Care> | null;
    return {
      mode: modes.find(([value]) => stored?.mode === value)?.[0] ?? defaults.mode,
      size: sizes.find(([value]) => stored?.size === value)?.[0] ?? defaults.size,
      breaks: typeof stored?.breaks === 'boolean' ? stored.breaks : defaults.breaks,
    };
  } catch {
    return defaults;
  }
}

export function CareProvider({ children }: { children: ReactNode }) {
  const [care, setCare] = useState(readCare);
  useEffect(() => {
    const root = document.documentElement;
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: 'numeric', hourCycle: 'h23' });
    const apply = () => {
      const now = Number(hour.format(new Date()));
      root.classList.toggle('warm-care', care.mode === 'always' || (care.mode === 'evening' && (now >= 18 || now < 6)));
      root.dataset.textSize = care.size;
    };
    apply();
    const timer = window.setInterval(apply, 30_000);
    return () => { window.clearInterval(timer); root.classList.remove('warm-care'); delete root.dataset.textSize; };
  }, [care.mode, care.size]);

  function save(value: Care) {
    setCare(value);
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Session preferences still work. */ }
  }

  return <CareContext.Provider value={{ care, save }}>{children}</CareContext.Provider>;
}

export function useCare() {
  return useContext(CareContext);
}

export function CareSettings() {
  const { care, save } = useCare();
  return <section id="sargow-care" className="card block care-settings" tabIndex={-1} aria-labelledby="sargow-care-heading">
    <h2 id="sargow-care-heading"><Eye size={20} aria-hidden="true" /> Sargow Care</h2>
    <p className="muted">These preferences apply in this browser.</p>
    <div className="care-grid">
      <div><p className="field-label">Warm screen tint</p>
        <FilterGroup items={modes} value={care.mode} label="Warm screen tint" onChange={(mode: Care['mode']) => save({ ...care, mode })} /></div>
      <div><p className="field-label">Text size</p>
        <FilterGroup items={sizes} value={care.size} label="Text size" onChange={(size: Care['size']) => save({ ...care, size })} /></div>
    </div>
    <label className="check-field"><input type="checkbox" checked={care.breaks} onChange={(event) => save({ ...care, breaks: event.target.checked })} />Remind me to take an eye break every 20 minutes in Study Space</label>
    <p className="muted">Night Quiet pauses study notifications from 10 pm to 7 am IST.</p>
  </section>;
}

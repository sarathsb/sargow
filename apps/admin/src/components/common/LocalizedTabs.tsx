import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'hi', label: 'हिन्दी' },
] as const;
export type Locale = (typeof LOCALES)[number]['code'];

/**
 * Language tabs for one piece of content. Each tab shows whether that
 * language is filled in; English is required (learners fall back to it).
 */
export function LocalizedTabs({
  filled,
  children,
}: {
  /** Which languages already have text. */
  filled: Partial<Record<Locale, boolean>>;
  children: (locale: Locale) => ReactNode;
}) {
  const [active, setActive] = useState<Locale>('en');
  return (
    <div className="grid gap-3">
      <div role="tablist" aria-label="Language" className="flex gap-1 border-b">
        {LOCALES.map((l) => (
          <button
            key={l.code}
            type="button"
            role="tab"
            aria-selected={active === l.code}
            onClick={() => setActive(l.code)}
            className={cn(
              '-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
              active === l.code && 'border-primary text-foreground',
            )}
          >
            {l.label}
            <span
              aria-label={filled[l.code] ? 'filled in' : l.code === 'en' ? 'required' : 'not written yet'}
              className={cn(
                'size-1.5 rounded-full',
                filled[l.code] ? 'bg-success' : l.code === 'en' ? 'bg-destructive' : 'bg-border',
              )}
            />
          </button>
        ))}
      </div>
      {/* Keep every language mounted so typing isn't lost when switching tabs. */}
      {LOCALES.map((l) => (
        <div key={l.code} role="tabpanel" hidden={active !== l.code} lang={l.code}>
          {children(l.code)}
        </div>
      ))}
    </div>
  );
}

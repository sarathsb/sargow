import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/content/classes', label: '1. Classes & chapters' },
  { to: '/content/materials', label: '2. Study materials' },
];

/** Classes and their materials are one place: set up the chapters, then upload to them. */
export function ContentSectionTabs() {
  return (
    <nav aria-label="Classes and materials" className="mb-4 flex gap-1 border-b">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground',
              isActive && 'border-primary text-foreground',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

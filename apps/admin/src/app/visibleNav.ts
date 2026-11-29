import { hasPermission, isPlatformAdmin, type Me } from '@/lib/session';
import { NAV_GROUPS, type NavGroup } from './nav';

/** Nav groups filtered to what this user may open. Empty groups are dropped. */
export function visibleGroups(me: Me | undefined): NavGroup[] {
  const platform = isPlatformAdmin(me);
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => (!i.platformOnly || platform) && hasPermission(me, i.permission)),
  })).filter((g) => g.items.length > 0);
}

import {
  BadgeDollarSignIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  ImageIcon,
  LinkIcon,
  UsersRoundIcon,
  BarChart3Icon,
  BuildingIcon,
  CalendarIcon,
  ClipboardCheckIcon,
  FileQuestionIcon,
  GlobeIcon,
  HeartHandshakeIcon,
  InboxIcon,
  LayersIcon,
  BookOpenIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  NewspaperIcon,
  PenLineIcon,
  ScrollTextIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  TagIcon,
  TrophyIcon,
  UserCogIcon,
  UsersIcon,
  VideoIcon,
  WalletIcon,
  BellIcon,
  GraduationCapIcon,
  ImagesIcon,
  ReceiptIcon,
  RepeatIcon,
  TicketPercentIcon,
  LibraryIcon,
  ListChecksIcon,
  TimerIcon,
} from 'lucide-react';

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Permission the API needs for this page; the item is hidden without it. */
  permission?: string;
  /** Other paths that belong to this item (its tabs). */
  also?: string[];
  /** Only for SUPER_ADMIN / ADMIN. */
  platformOnly?: boolean;
  keywords?: string[];
};

export type NavGroup = { id: string; label: string; items: NavItem[]; addon?: boolean };

// Learners first; the institute CRM is a collapsible add-on group at the end (CLAUDE.md).
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboardIcon, keywords: ['home', 'kpi'] },
      { to: '/analytics', label: 'Learner analytics', icon: BarChart3Icon, permission: 'analytics.read' },
    ],
  },
  {
    id: 'learners',
    label: 'Learners',
    items: [
      { to: '/users', label: 'Users & learners', icon: UsersIcon, permission: 'user.read', keywords: ['students'] },
      { to: '/leaderboard', label: 'Leaderboards', icon: TrophyIcon, permission: 'leaderboard.manage' },
    ],
  },
  {
    id: 'content',
    label: 'Content',
    items: [
      { to: '/content/classes', also: ['/content/exams', '/content/materials', '/content/groups'], label: 'Classes & materials', icon: LayersIcon, permission: 'question.read', keywords: ['taxonomy', 'exams', 'groups', 'subjects', 'chapters', 'study materials', 'notes', 'pdf', 'question papers', 'previous year'] },
      { to: '/content/questions', label: 'Question bank', icon: FileQuestionIcon, permission: 'question.read', keywords: ['mcq'] },
      { to: '/content/feed', label: 'News, CA & GK', icon: NewspaperIcon, permission: 'content.read' },
      { to: '/content/blogs', label: 'Blogs & articles', icon: PenLineIcon, permission: 'content.read' },
      { to: '/content/data', label: 'Import & export', icon: FileSpreadsheetIcon, permission: 'content.read', keywords: ['csv', 'download', 'template', 'bulk', 'upload', 'excel'] },
      { to: '/content/comments', label: 'Comments', icon: MessageSquareIcon, permission: 'content.read' },
      { to: '/content/media', label: 'Media library', icon: ImagesIcon, permission: 'content.read', keywords: ['files', 'uploads', 'pdf'] },
    ],
  },
  {
    id: 'assessments',
    label: 'Assessments',
    items: [
      { to: '/assessments/quizzes', label: 'Quizzes', icon: ListChecksIcon, permission: 'question.read', keywords: ['test', 'daily quiz'] },
      { to: '/assessments/mocks', label: 'Mock tests', icon: TimerIcon, permission: 'question.read', keywords: ['exam', 'full test'] },
    ],
  },
  {
    id: 'live',
    label: 'Courses & live',
    items: [
      { to: '/courses', label: 'Courses', icon: LibraryIcon, permission: 'content.read', keywords: ['crash course', 'cohort', 'enrol'] },
      { to: '/live/classes', label: 'Live classes', icon: VideoIcon, permission: 'live.manage', keywords: ['bookings'] },
      { to: '/live/teachers', label: 'Teachers', icon: GraduationCapIcon, permission: 'teacher.verify' },
    ],
  },
  {
    id: 'revenue',
    label: 'Revenue',
    items: [
      { to: '/revenue/plans', label: 'Plans', icon: TagIcon, permission: 'subscription.read', keywords: ['price', 'pricing'] },
      { to: '/revenue/subscriptions', label: 'Subscriptions', icon: RepeatIcon, permission: 'subscription.read', keywords: ['premium', 'auto-pay'] },
      { to: '/revenue/transactions', label: 'Transactions', icon: ReceiptIcon, permission: 'payment.read', keywords: ['payments', 'refund', 'receipt'] },
      { to: '/revenue/coupons', label: 'Coupons', icon: TicketPercentIcon, permission: 'coupon.manage', keywords: ['promo', 'discount'] },
    ],
  },
  {
    id: 'engage',
    label: 'Engagement',
    items: [
      { to: '/engage/campaigns', label: 'Campaigns', icon: MegaphoneIcon, permission: 'campaign.manage', keywords: ['push', 'email', 'notification', 'broadcast'] },
      { to: '/engage/push-settings', label: 'Push settings', icon: BellIcon, permission: 'campaign.manage', keywords: ['notification', 'reminder', 'socket'] },
      { to: '/engage/segments', label: 'Segments', icon: UsersRoundIcon, permission: 'campaign.manage', keywords: ['audience'] },
      { to: '/engage/templates', label: 'Templates', icon: FileTextIcon, permission: 'campaign.manage', keywords: ['message'] },
      { to: '/engage/banners', label: 'Banners', icon: ImageIcon, permission: 'banner.manage', keywords: ['promo'] },
      { to: '/exam-dates', label: 'Exam dates', icon: FileTextIcon, permission: 'content.publish', platformOnly: true, keywords: ['last date', 'notification', 'psc', 'sslc'] },
      { to: '/revision-cards', label: 'Revision cards', icon: FileTextIcon, permission: 'content.publish', platformOnly: true, keywords: ['flashcards', 'viva', 'answer writing'] },
      { to: '/exam-checklist', label: 'Exam checklist', icon: FileTextIcon, permission: 'content.publish', platformOnly: true, keywords: ['exam day', 'study plan'] },
      { to: '/engage/ads', label: 'Ads', icon: BadgeDollarSignIcon, permission: 'ads.manage', keywords: ['admob', 'monetization'] },
      { to: '/engage/affiliates', label: 'Affiliates', icon: LinkIcon, permission: 'affiliate.manage', keywords: ['partner', 'clicks'] },
      { to: '/waitlist', label: 'Waitlist', icon: UsersRoundIcon, permission: 'waitlist.read', platformOnly: true, keywords: ['signups', 'website', 'register', 'early access'] },
    ],
  },
  {
    id: 'partners',
    label: 'Partners',
    items: [
      { to: '/institutes', label: 'All institutes', icon: GlobeIcon, permission: 'organization.read', platformOnly: true },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    items: [
      { to: '/roles', label: 'Staff & roles', icon: ShieldIcon, permission: 'user.read' },
      { to: '/settings/audit', label: 'Audit log', icon: ScrollTextIcon, permission: 'audit.read', keywords: ['history', 'activity'] },
      { to: '/settings/sessions', label: 'Sessions', icon: ShieldIcon, keywords: ['devices', 'sign out'] },
      { to: '/settings/general', label: 'Settings', icon: SlidersHorizontalIcon, permission: 'settings.manage', keywords: ['maintenance', 'support'] },
      { to: '/system', label: 'System', icon: SlidersHorizontalIcon, permission: 'featureFlag.manage', keywords: ['flags'] },
      { to: '/settings/profile', label: 'My profile', icon: UserCogIcon, keywords: ['account', 'name', 'language'] },
    ],
  },
  {
    id: 'crm',
    label: 'Institute CRM',
    addon: true,
    items: [
      { to: '/institute-dashboard', label: 'Institute ops', icon: BuildingIcon },
      { to: '/leads', label: 'Enquiries', icon: InboxIcon },
      { to: '/institute', label: 'Organization', icon: BuildingIcon },
      { to: '/people', label: 'People & batches', icon: UsersIcon },
      { to: '/lms', label: 'Institute learning', icon: BookOpenIcon },
      { to: '/exams-attendance', label: 'Exams & attendance', icon: ClipboardCheckIcon },
      { to: '/timetable', label: 'Timetable', icon: CalendarIcon },
      { to: '/fees', label: 'Fees', icon: WalletIcon },
      { to: '/notifications', label: 'Announcements', icon: BellIcon },
      { to: '/parents', label: 'Parent portal', icon: HeartHandshakeIcon },
    ],
  },
];

/** Breadcrumb trail for a path: group label, page label, then any deeper segment. */
export function breadcrumbsFor(pathname: string): string[] {
  let best: { group: NavGroup; item: NavItem } | null = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const match = item.to === '/' ? pathname === '/' : [item.to, ...(item.also ?? [])].some((to) => pathname === to || pathname.startsWith(to + '/'));
      if (match && (!best || item.to.length > best.item.to.length)) best = { group, item };
    }
  }
  if (!best) return [];
  const base = [best.item.to, ...(best.item.also ?? [])].find((to) => pathname.startsWith(to)) ?? best.item.to;
  const rest = pathname.slice(base.length).split('/').filter(Boolean);
  const tail = rest.length ? [rest[rest.length - 1] === 'new' ? 'New' : rest.includes('edit') ? 'Edit' : 'Details'] : [];
  return [best.group.label, best.item.label, ...tail];
}

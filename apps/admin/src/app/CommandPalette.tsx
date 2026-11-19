import { useQuery } from '@tanstack/react-query';
import { BookOpenIcon, FileQuestionIcon, FileUpIcon, Loader2Icon, LogOutIcon, MoonIcon, PlusIcon, SunIcon, UserIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { hasPermission, useMe } from '@/lib/session';
import { toggleTheme, useTheme } from '@/lib/theme';
import { visibleGroups } from './visibleNav';

type Hit = { kind: 'user' | 'question' | 'material'; id: string; title: string; subtitle: string | null };
const HIT_ICON = { user: UserIcon, question: FileQuestionIcon, material: BookOpenIcon };
const hitPath = (h: Hit) =>
  h.kind === 'user' ? `/users/${h.id}` : h.kind === 'question' ? `/content/questions/${h.id}` : `/content/materials?search=${encodeURIComponent(h.title)}`;

/** Global search across users, questions and materials (only what you may read). */
function useGlobalSearch(text: string) {
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 250);
    return () => window.clearTimeout(t);
  }, [text]);
  return useQuery({
    queryKey: ['admin', 'search', q],
    queryFn: () => api<Hit[]>(`/admin/search?q=${encodeURIComponent(q)}`, {}, { skipOrgHeader: true }),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });
}

/** Ctrl/Cmd+K: search records, jump to any page you can open, or run a quick action. */
export function CommandPalette({
  open,
  onOpenChange,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSignOut: () => void;
}) {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const theme = useTheme();
  const [text, setText] = useState('');
  const search = useGlobalSearch(text);
  const hits = text.trim().length >= 2 ? (search.data ?? []) : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    setText('');
    fn();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="max-w-xl! overflow-hidden p-0">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">Search pages and actions</DialogDescription>
        <Command loop>
          <CommandInput placeholder="Search users, questions, materials or pages…" value={text} onValueChange={setText} />
          <CommandList>
            <CommandEmpty>{search.isFetching ? 'Searching…' : 'Nothing matches.'}</CommandEmpty>
            {hits.length || search.isFetching ? (
              <CommandGroup heading={search.isFetching ? 'Searching…' : 'Records'}>
                {search.isFetching && !hits.length ? (
                  <CommandItem disabled value={text}>
                    <Loader2Icon className="animate-spin" /> Searching…
                  </CommandItem>
                ) : null}
                {hits.map((h) => {
                  const Icon = HIT_ICON[h.kind];
                  return (
                    <CommandItem key={h.kind + h.id} value={`${text} ${h.kind} ${h.id}`} onSelect={() => run(() => navigate(hitPath(h)))}>
                      <Icon />
                      <span className="min-w-0 flex-1 truncate">{h.title}</span>
                      {h.subtitle ? <span className="max-w-48 truncate text-xs text-muted-foreground">{h.subtitle}</span> : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
            <CommandGroup heading="Actions">
              {hasPermission(me, 'question.create') ? (
                <>
                  <CommandItem onSelect={() => run(() => navigate('/content/questions/new'))}>
                    <PlusIcon /> New question
                  </CommandItem>
                  <CommandItem onSelect={() => run(() => navigate('/content/questions/import'))}>
                    <FileUpIcon /> Import questions
                  </CommandItem>
                </>
              ) : null}
              <CommandItem keywords={['dark', 'light', 'theme']} onSelect={() => run(toggleTheme)}>
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                Switch to {theme === 'dark' ? 'light' : 'dark'} mode
              </CommandItem>
              <CommandItem keywords={['logout', 'sign out']} onSelect={() => run(onSignOut)}>
                <LogOutIcon /> Sign out
              </CommandItem>
            </CommandGroup>
            {visibleGroups(me).map((group) => (
              <CommandGroup key={group.id} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${group.label} ${item.label}`}
                    keywords={item.keywords}
                    onSelect={() => run(() => navigate(item.to))}
                  >
                    <item.icon />
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

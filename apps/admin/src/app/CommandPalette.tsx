import { FileUpIcon, LogOutIcon, MoonIcon, PlusIcon, SunIcon } from 'lucide-react';
import { useEffect } from 'react';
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
import { hasPermission, useMe } from '@/lib/session';
import { toggleTheme, useTheme } from '@/lib/theme';
import { visibleGroups } from './visibleNav';

/** Ctrl/Cmd+K: jump to any page you can open, or run a quick action. */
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
    fn();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="max-w-xl! overflow-hidden p-0">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">Search pages and actions</DialogDescription>
        <Command loop>
          <CommandInput placeholder="Go to a page or run an action…" />
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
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

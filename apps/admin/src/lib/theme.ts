import { useSyncExternalStore } from 'react';
import { readStorage, writeStorage } from './utils';

export type Theme = 'light' | 'dark';
const KEY = 'sargow_theme';
const listeners = new Set<() => void>();

function current(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  writeStorage(KEY, theme);
  listeners.forEach((l) => l());
}

export function toggleTheme() {
  setTheme(current() === 'dark' ? 'light' : 'dark');
}

// Follow the OS setting until the user picks a theme themselves.
if (typeof window !== 'undefined') {
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', (e) => {
      if (readStorage(KEY)) return;
      document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
      listeners.forEach((l) => l());
    });
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    current,
    () => 'light',
  );
}

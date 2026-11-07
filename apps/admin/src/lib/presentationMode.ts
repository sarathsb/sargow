/** Explicit presentation mode — never auto-enabled by API failures. */

const KEY = 'vm_presentation_mode';

/** Dev builds only, unless VITE_ALLOW_PRESENTATION_MODE=true in the bundle. */
export function isPresentationModeAllowed(): boolean {
  return (
    import.meta.env.DEV === true ||
    import.meta.env.VITE_ALLOW_PRESENTATION_MODE === 'true'
  );
}

export function isPresentationMode() {
  if (!isPresentationModeAllowed()) {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1') {
      localStorage.removeItem(KEY);
    }
    return false;
  }
  return localStorage.getItem(KEY) === '1';
}

export function setPresentationMode(enabled: boolean) {
  if (!isPresentationModeAllowed()) return;
  if (enabled) localStorage.setItem(KEY, '1');
  else localStorage.removeItem(KEY);
}

export function togglePresentationMode() {
  if (!isPresentationModeAllowed()) return false;
  setPresentationMode(!isPresentationMode());
  return isPresentationMode();
}

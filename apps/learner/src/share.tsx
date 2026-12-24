import { Share2 } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { ErrorState } from './ui';

/** True when the text went to the clipboard because the browser has no share sheet. */
export async function shareText(text: string) {
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text }); } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    }
    return false;
  }
  await navigator.clipboard.writeText(text);
  return true;
}

export function ShareButton({ text, label = 'Share' }: { text: string; label?: string }) {
  const share = useMutation({ mutationFn: () => shareText(text) });
  return <>
    <button className="button secondary" type="button" disabled={share.isPending} onClick={() => share.mutate()}><Share2 size={17} />{label}</button>
    {share.data && <span className="success-text" role="status">Copied.</span>}
    {share.error && <ErrorState error={share.error} />}
  </>;
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(text) });
  return <>
    <button className="button secondary" type="button" onClick={() => copy.mutate()}>{label}</button>
    {copy.isSuccess && <span className="success-text" role="status">Copied.</span>}
    {copy.error && <span className="field-error" role="alert">Select and copy the code yourself.</span>}
  </>;
}

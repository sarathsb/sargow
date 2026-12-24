import { useEffect, useRef, useState } from 'react';
import { Wrench } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { maintenanceEvent, publicRequest } from './api';
import { ErrorState, IconTile } from './ui';

interface Maintenance { enabled: boolean; message: { en: string; ml?: string } }

/** Covers the page while the API is closed. The page stays mounted, so unsent work is still there afterwards. */
export function MaintenanceGate() {
  const queries = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState<Maintenance['message'] | null>(null);
  const check = useMutation({
    mutationFn: () => publicRequest<Maintenance>('/public/maintenance'),
    onSuccess: async (state) => {
      setMessage(state.enabled ? state.message : null);
      if (!state.enabled) await queries.invalidateQueries();
    },
  });
  const { mutate: load } = check;

  useEffect(() => {
    const show = (event: Event) => {
      setMessage((current) => {
        if (!current) load();
        return current ?? { en: (event as CustomEvent<string>).detail };
      });
    };
    window.addEventListener(maintenanceEvent, show);
    return () => window.removeEventListener(maintenanceEvent, show);
  }, [load]);

  const open = message !== null;
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return <dialog ref={dialog} className="maintenance" aria-labelledby="maintenance-title" onCancel={(event) => event.preventDefault()}>
    <IconTile icon={Wrench} tone="warm" />
    <h2 id="maintenance-title">Sargow is being updated</h2>
    <p>{message?.en}</p>
    {message?.ml && <p lang="ml">{message.ml}</p>}
    {check.error && <ErrorState error={check.error} />}
    <button className="button" type="button" disabled={check.isPending} onClick={() => check.mutate()}>{check.isPending ? 'Checking…' : 'Try again'}</button>
  </dialog>;
}

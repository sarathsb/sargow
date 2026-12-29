import { Loader2Icon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useBlocker } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { readStorage, writeStorage } from '@/lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

const DRAFT_PREFIX = 'sargow_draft:';

/** Saves form values to localStorage while the user types; returns a saved draft to offer. */
export function useAutosaveDraft<T extends FieldValues>(form: UseFormReturn<T>, key: string | undefined) {
  const storageKey = key ? DRAFT_PREFIX + key : null;
  const [draft, setDraft] = useState<T | null>(() => {
    if (!storageKey) return null;
    try {
      const raw = readStorage(storageKey);
      return raw ? (JSON.parse(raw) as { values: T }).values : null;
    } catch {
      return null;
    }
  });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!storageKey) return;
    const sub = form.watch((values) => {
      if (!form.formState.isDirty) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => writeStorage(storageKey, JSON.stringify({ values, savedAt: Date.now() })),
        800,
      );
    });
    return () => {
      sub.unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, [form, storageKey]);

  return {
    draft,
    restore: () => {
      // A draft saved before a field existed keeps that field's current value.
      if (draft) form.reset({ ...form.getValues(), ...draft }, { keepDefaultValues: true });
      setDraft(null);
    },
    discard: () => {
      if (storageKey) writeStorage(storageKey, null);
      setDraft(null);
    },
    clear: () => {
      window.clearTimeout(timer.current);
      if (storageKey) writeStorage(storageKey, null);
    },
  };
}

/** Warns before leaving (in-app navigation or tab close) while `dirty` is true. */
export function useUnsavedChangesGuard(dirty: boolean) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
  return blocker;
}

/**
 * Standard form frame: sticky save bar, autosaved draft (pass `draftKey` for long
 * forms), and an unsaved-changes warning. Validation comes from the form's Zod resolver.
 */
export function FormShell<T extends FieldValues>({
  form,
  onSubmit,
  draftKey,
  submitLabel = 'Save changes',
  children,
}: {
  form: UseFormReturn<T>;
  onSubmit: (values: T) => Promise<unknown>;
  draftKey?: string;
  submitLabel?: string;
  children: ReactNode;
}) {
  const { isDirty, isSubmitting } = form.formState;
  const autosave = useAutosaveDraft(form, draftKey);
  const blocker = useUnsavedChangesGuard(isDirty && !isSubmitting);

  const submit = form.handleSubmit(async (values) => {
    await onSubmit(values);
    autosave.clear();
    form.reset(values);
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {autosave.draft ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-info-soft px-3 py-2 text-sm">
          <span>You have unsaved changes from an earlier visit.</span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" onClick={autosave.discard}>
              Discard
            </Button>
            <Button size="sm" onClick={autosave.restore}>
              Restore draft
            </Button>
          </span>
        </div>
      ) : null}
      {children}
      <div className="sticky bottom-3 flex items-center justify-end gap-2 rounded-xl border bg-card/95 px-4 py-3 shadow-sm backdrop-blur">
        {isDirty ? <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span> : null}
        <Button variant="outline" disabled={!isDirty || isSubmitting} onClick={() => form.reset()}>
          Cancel
        </Button>
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? <Loader2Icon className="animate-spin" /> : null}
          {submitLabel}
        </Button>
      </div>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        title="Leave without saving?"
        description="Your changes on this page will be lost."
        actionLabel="Leave page"
        onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
      />
    </form>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormShell } from '@/components/common/FormShell';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { meQueryKey, useMe } from '@/lib/session';

const schema = z.object({
  displayName: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?\d{10,15})?$/, 'Use 10–15 digits, optionally starting with +'),
  locale: z.enum(['en', 'ml', 'hi']),
});
type Values = z.infer<typeof schema>;

export function ProfilePage() {
  const me = useMe();
  const qc = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: '', phone: '', locale: 'en' },
  });

  useEffect(() => {
    if (!me.data) return;
    form.reset({
      displayName: me.data.displayName ?? '',
      phone: me.data.phone ?? '',
      locale: (['en', 'ml', 'hi'].includes(me.data.locale ?? '') ? me.data.locale : 'en') as Values['locale'],
    });
  }, [me.data, form]);

  const save = useMutation({
    mutationFn: (values: Values) =>
      api('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ ...values, phone: values.phone || undefined }),
      }, { skipOrgHeader: true }),
    onSuccess: () => {
      toast.success('Profile saved');
      qc.invalidateQueries({ queryKey: meQueryKey });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not save'),
  });

  const { errors } = form.formState;

  return (
    <>
      <PageHeader title="My profile" description="How your name appears to other staff and in the audit log." />
      {me.isPending ? (
        <Skeleton className="h-64 max-w-2xl" />
      ) : me.isError ? (
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      ) : (
        <div className="max-w-2xl">
          <FormShell form={form} draftKey={`profile:${me.data.id}`} onSubmit={(v) => save.mutateAsync(v)}>
            <Card className="grid gap-4 p-5">
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" value={me.data.email ?? ''} disabled />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="displayName">Display name</Label>
                <Input id="displayName" aria-invalid={Boolean(errors.displayName)} {...form.register('displayName')} />
                {errors.displayName ? <p className="text-xs text-destructive">{errors.displayName.message}</p> : null}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" inputMode="tel" aria-invalid={Boolean(errors.phone)} {...form.register('phone')} />
                {errors.phone ? <p className="text-xs text-destructive">{errors.phone.message}</p> : null}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="locale">Language</Label>
                <Controller
                  control={form.control}
                  name="locale"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="locale" className="w-60">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="ml">മലയാളം (Malayalam)</SelectItem>
                        <SelectItem value="hi">हिन्दी (Hindi)</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </Card>
          </FormShell>
        </div>
      )}
    </>
  );
}

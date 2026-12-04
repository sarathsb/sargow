import { zodResolver } from '@hookform/resolvers/zod';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeftIcon, DownloadIcon, StarIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormShell } from '@/components/common/FormShell';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { cleanLocalized, type ContentItem, type Localized, useContentItem, useImportPib, useSaveContent } from '../api';
import { ContentStatusBadge, VersionHistory, WorkflowActions } from '../components';
import { ContentListPage, FilterSelect } from '../ContentListPage';

type FeedKind = 'NEWS' | 'CURRENT_AFFAIRS' | 'GK';
type Feed = ContentItem & {
  kind: FeedKind;
  category: string;
  summary: Localized | null;
  sourceName: string | null;
  sourceUrl: string | null;
  isHighlight: boolean;
};

const KINDS: Array<{ value: FeedKind; label: string }> = [
  { value: 'NEWS', label: 'News' },
  { value: 'CURRENT_AFFAIRS', label: 'Current affairs' },
  { value: 'GK', label: 'GK' },
];

const feedColumns: ColumnDef<Feed, unknown>[] = [
  {
    id: 'kind',
    accessorFn: (r) => r.kind,
    header: 'Type',
    meta: { label: 'Type' },
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-1">
        <Badge variant="secondary">{KINDS.find((k) => k.value === row.original.kind)?.label}</Badge>
        {row.original.isHighlight ? <StarIcon className="size-3.5 fill-current text-warning" aria-label="Highlighted" /> : null}
      </span>
    ),
  },
  { id: 'category', accessorFn: (r) => r.category, header: 'Category', meta: { label: 'Category' } },
];

export function FeedListPage() {
  const importPib = useImportPib();
  return (
    <ContentListPage<Feed>
      kind="feed"
      title="News, current affairs & GK"
      description="Short daily items for the learner feed. News needs a source."
      newPath="/content/feed/new"
      editPath={(r) => `/content/feed/${r.id}`}
      extraColumns={feedColumns}
      showLanguage={false}
      extraActions={
        <Button size="sm" variant="outline" disabled={importPib.isPending} onClick={() => importPib.mutate()}>
          <DownloadIcon /> {importPib.isPending ? 'Importing…' : 'Import from PIB'}
        </Button>
      }
      extraFilters={(list) => (
        <FilterSelect label="Type" value={list.params.filters.type} options={KINDS} onChange={(v) => list.setFilter('type', v)} />
      )}
    />
  );
}

const loc = z.object({ en: z.string().max(300), ml: z.string().max(300), hi: z.string().max(300) });
const schema = z
  .object({
    kind: z.enum(['NEWS', 'CURRENT_AFFAIRS', 'GK']),
    category: z.string().trim().min(2, 'Add a category').max(40),
    title: loc.refine((v) => v.en.trim().length > 0, { message: 'English title is required', path: ['en'] }),
    summary: z.object({ en: z.string().max(2000), ml: z.string().max(2000), hi: z.string().max(2000) }),
    sourceName: z.string().max(120),
    sourceUrl: z.union([z.literal(''), z.url('Use a full https:// link')]),
    isHighlight: z.boolean(),
  })
  .refine((v) => v.kind !== 'NEWS' || (v.sourceName.trim() && v.sourceUrl), {
    message: 'News needs a source name and link',
    path: ['sourceUrl'],
  });
type Values = z.infer<typeof schema>;
const full = (v: Localized | null | undefined) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });

export function FeedEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const item = useContentItem<Feed>('feed', id);
  const save = useSaveContent<Record<string, unknown>>('/admin/feed', 'feed');
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { kind: 'CURRENT_AFFAIRS', category: '', title: full(null), summary: full(null), sourceName: '', sourceUrl: '', isHighlight: false },
  });
  const { errors } = form.formState;

  useEffect(() => {
    const f = item.data;
    if (!f) return;
    form.reset({
      kind: f.kind,
      category: f.category,
      title: full(f.title),
      summary: full(f.summary),
      sourceName: f.sourceName ?? '',
      sourceUrl: f.sourceUrl ?? '',
      isHighlight: f.isHighlight,
    });
  }, [item.data, form]);

  if (id && item.isPending) return <Skeleton className="h-96" />;
  if (id && item.isError) return <ErrorState error={item.error} onRetry={() => item.refetch()} />;
  const w = form.watch();

  const onSubmit = async (v: Values) => {
    const summary = cleanLocalized(v.summary);
    const body = {
      ...(id ? {} : { kind: v.kind }),
      category: v.category.trim(),
      title: cleanLocalized(v.title),
      ...(Object.keys(summary).length ? { summary } : {}),
      sourceName: v.sourceName.trim() || undefined,
      sourceUrl: v.sourceUrl || undefined,
      isHighlight: v.isHighlight,
    };
    try {
      const saved = await save.mutateAsync({ id, body });
      toast.success(id ? 'Saved' : 'Draft created');
      if (!id) navigate(`/content/feed/${saved.id}`, { replace: true });
      else item.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  return (
    <PermissionGate permission={id ? 'content.update' : 'content.create'} page>
      <Link to="/content/feed" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All feed items
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? w.title.en || 'Untitled' : 'New feed item'}</h1>
        {item.data ? <ContentStatusBadge status={item.data.status} scheduledAt={item.data.scheduledAt} /> : null}
        {item.data ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <VersionHistory kind="feed" id={item.data.id} />
            <WorkflowActions kind="feed" item={item.data} disabled={form.formState.isDirty} />
          </div>
        ) : null}
      </div>
      <div className="max-w-3xl">
        <FormShell form={form} draftKey={`feed:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save changes' : 'Create draft'}>
          <Card className="grid gap-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="kind">Type</Label>
                <Controller
                  control={form.control}
                  name="kind"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={Boolean(id)}>
                      <SelectTrigger id="kind">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {KINDS.map((k) => (
                          <SelectItem key={k.value} value={k.value}>
                            {k.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="category">Category</Label>
                <Input id="category" placeholder="e.g. Kerala, Science" aria-invalid={Boolean(errors.category)} {...form.register('category')} />
                {errors.category ? <p className="text-xs text-destructive">{errors.category.message}</p> : null}
              </div>
            </div>
            <LocalizedTabs filled={{ en: Boolean(w.title.en), ml: Boolean(w.title.ml), hi: Boolean(w.title.hi) }}>
              {(l) => (
                <div className="grid gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`ftitle-${l}`}>Headline</Label>
                    <Input id={`ftitle-${l}`} {...form.register(`title.${l}`)} />
                    {errors.title?.[l] ? <p className="text-xs text-destructive">{errors.title[l]?.message}</p> : null}
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`fsummary-${l}`}>Summary</Label>
                    <Textarea id={`fsummary-${l}`} rows={4} {...form.register(`summary.${l}`)} />
                  </div>
                </div>
              )}
            </LocalizedTabs>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="sourceName">Source</Label>
                <Input id="sourceName" placeholder="e.g. The Hindu" {...form.register('sourceName')} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sourceUrl">Source link</Label>
                <Input id="sourceUrl" placeholder="https://…" {...form.register('sourceUrl')} />
                {errors.sourceUrl ? <p className="text-xs text-destructive">{errors.sourceUrl.message}</p> : null}
              </div>
            </div>
            <Controller
              control={form.control}
              name="isHighlight"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                  Highlight at the top of the feed
                </label>
              )}
            />
          </Card>
        </FormShell>
      </div>
    </PermissionGate>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeftIcon, FileIcon, Loader2Icon, UploadIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FormShell } from '@/components/common/FormShell';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { PermissionGate } from '@/components/common/PermissionGate';
import { RichTextEditor } from '@/components/common/RichTextEditor';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { localized } from '@/lib/utils';
import { acceptFor, MATERIAL_KINDS, type MaterialKind, parseConceptMapJson } from '../../content/materials/materialForm';
import { FILE_KINDS, materialSchema as schema, type MaterialValues as Values } from '../materialSchema';
import { uploadPlatformMedia } from '../../content/materials/api';
import { cleanLocalized, type ContentItem, type Localized, useContentItem, useSaveContent } from '../api';
import { AutoTranslateButton, ContentStatusBadge, VersionHistory, WorkflowActions } from '../components';
import { ContentListPage, FilterSelect } from '../ContentListPage';
import { ContentSectionTabs } from '../ContentSectionTabs';
import { TaxonomyPicker } from '../TaxonomyPicker';
import { slugFor } from '../tree';

type Media = { id: string; mimeType: string; url: string | null; originalName: string | null };
type Material = ContentItem & {
  slug: string;
  kind: MaterialKind;
  description: Localized | null;
  locale: string;
  isPremium: boolean;
  examId: string | null;
  subjectId: string | null;
  topicId: string | null;
  durationSec: number | null;
  interactiveUrl: string | null;
  conceptMap: unknown;
  currentVersion: number;
  paperType: Values['paperType'] | null;
  paperYear: number | null;
  exam?: { name: Localized } | null;
  subject?: { name: Localized } | null;
  topic?: { name: Localized } | null;
  latest?: { version: number; body: Localized | null; media: Media | null } | null;
};

const KIND_LABEL = Object.fromEntries(MATERIAL_KINDS) as Record<MaterialKind, string>;

/** What the list shows under Chapter: a paper has a subject and year instead. */
const placeOf = (r: Material) =>
  r.kind === 'QUESTION_PAPER'
    ? [localized(r.subject?.name) || 'All subjects', r.paperType === 'MODEL' ? 'Model' : 'Previous year', r.paperYear].filter(Boolean).join(' · ')
    : localized(r.topic?.name);

const materialColumns: ColumnDef<Material, unknown>[] = [
  {
    id: 'kind',
    accessorFn: (r) => KIND_LABEL[r.kind],
    header: 'Type',
    meta: { label: 'Type' },
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-1">
        <Badge variant="secondary">{KIND_LABEL[row.original.kind]}</Badge>
        {row.original.isPremium ? <Badge>Premium</Badge> : null}
      </span>
    ),
  },
  {
    id: 'chapter',
    accessorFn: placeOf,
    header: 'Chapter',
    meta: { label: 'Chapter' },
    cell: ({ row }) => (
      <span className="block max-w-48 truncate text-sm">
        {placeOf(row.original) || '—'}
        <span className="block truncate text-xs text-muted-foreground">{localized(row.original.exam?.name)}</span>
      </span>
    ),
  },
  { id: 'version', accessorFn: (r) => r.currentVersion, header: 'Ver.', meta: { label: 'Version', align: 'right' } },
];

export function MaterialListPage() {
  return (
    <ContentListPage<Material>
      kind="materials"
      tabs={<ContentSectionTabs />}
      title="Study materials"
      description="Notes, PDFs, videos and activities for each chapter, and question papers for each exam."
      newPath="/content/materials/new"
      editPath={(r) => `/content/materials/${r.id}`}
      extraColumns={materialColumns}
      extraFilters={(list) => (
        <FilterSelect
          label="Type"
          value={list.params.filters.type}
          options={MATERIAL_KINDS.map(([value, label]) => ({ value, label }))}
          onChange={(v) => list.setFilter('type', v)}
        />
      )}
    />
  );
}


const full = (v: Localized | null | undefined) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });

function Preview({ media }: { media: Media | null }) {
  if (!media?.url) return null;
  if (media.mimeType === 'application/pdf')
    return <iframe title="PDF preview" src={media.url} className="h-[480px] w-full rounded-md border bg-white" />;
  if (media.mimeType.startsWith('image/')) return <img src={media.url} alt="" className="max-h-96 rounded-md border" />;
  if (media.mimeType.startsWith('video/')) return <video src={media.url} controls className="max-h-96 w-full rounded-md border" />;
  return null;
}

export function MaterialEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  // "Add material" on a chapter passes the chapter along, so it is already picked.
  const [query] = useSearchParams();
  const item = useContentItem<Material>('materials', id);
  const save = useSaveContent<Record<string, unknown>>('/admin/study-materials', 'materials');
  const [media, setMedia] = useState<Media | null>(null);
  const [uploading, setUploading] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      slug: '', kind: query.get('kind') === 'QUESTION_PAPER' ? 'QUESTION_PAPER' : 'PDF', paperType: 'PREVIOUS', paperYear: '', locale: 'en', title: full(null), description: full(null), body: full(null),
      tax: { examId: query.get('examId') ?? '', subjectId: query.get('subjectId') ?? '', topicId: query.get('topicId') ?? '' }, isPremium: false, durationMin: '', interactiveUrl: '', conceptMapText: '', mediaId: '',
    },
  });
  const { errors } = form.formState;

  // A new file gets its slug from the title, until someone types their own.
  const [tail] = useState(() => Date.now().toString(36).slice(-4));
  const englishTitle = form.watch('title.en');
  const ownSlug = Boolean(form.formState.dirtyFields.slug);
  useEffect(() => {
    if (id || ownSlug) return;
    form.setValue('slug', englishTitle.trim() ? `${slugFor(englishTitle, 0, 110)}-${tail}` : '');
  }, [id, ownSlug, englishTitle, tail, form]);

  useEffect(() => {
    const m = item.data;
    if (!m) return;
    setMedia(m.latest?.media ?? null);
    form.reset({
      slug: m.slug,
      kind: m.kind,
      locale: (m.locale as Values['locale']) ?? 'en',
      title: full(m.title),
      description: full(m.description),
      body: full(m.latest?.body),
      tax: { examId: m.examId ?? '', subjectId: m.subjectId ?? '', topicId: m.topicId ?? '' },
      isPremium: m.isPremium,
      durationMin: m.durationSec ? String(Math.round(m.durationSec / 60)) : '',
      interactiveUrl: m.interactiveUrl ?? '',
      conceptMapText: m.conceptMap ? JSON.stringify(m.conceptMap, null, 2) : '',
      mediaId: m.latest?.media?.id ?? '',
      paperType: m.paperType ?? 'PREVIOUS',
      paperYear: m.paperYear ? String(m.paperYear) : '',
    });
  }, [item.data, form]);

  if (id && item.isPending) return <Skeleton className="h-96" />;
  if (id && item.isError) return <ErrorState error={item.error} onRetry={() => item.refetch()} />;
  const w = form.watch();

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const asset = await uploadPlatformMedia(file);
      setMedia({ id: asset.id, mimeType: asset.mimeType, url: URL.createObjectURL(file), originalName: file.name });
      form.setValue('mediaId', asset.id, { shouldDirty: true, shouldValidate: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = async (v: Values) => {
    const description = cleanLocalized(v.description);
    const body = cleanLocalized(v.body);
    const changedFile = v.mediaId && v.mediaId !== item.data?.latest?.media?.id;
    const changedBody = JSON.stringify(body) !== JSON.stringify(cleanLocalized(full(item.data?.latest?.body)));
    const isPaper = v.kind === 'QUESTION_PAPER';
    const payload = {
      // The address is fixed once created; the update API does not take it.
      ...(id ? {} : { slug: v.slug }),
      kind: v.kind,
      locale: v.locale,
      title: cleanLocalized(v.title),
      ...(Object.keys(description).length ? { description } : id ? { description: null } : {}),
      examId: v.tax.examId,
      subjectId: v.tax.subjectId || null,
      topicId: isPaper ? null : v.tax.topicId,
      ...(isPaper ? { paperType: v.paperType, paperYear: Number(v.paperYear) } : {}),
      isPremium: v.isPremium,
      ...(v.durationMin ? { durationSec: Number(v.durationMin) * 60 } : {}),
      ...(v.kind === 'INTERACTIVE' ? { interactiveUrl: v.interactiveUrl.trim() } : {}),
      ...(v.kind === 'CONCEPT_MAP' && v.conceptMapText.trim() ? { conceptMap: parseConceptMapJson(v.conceptMapText).map } : {}),
      // A new file or body makes a new version; unchanged ones are not resent.
      ...(!id || changedFile ? (v.mediaId ? { mediaId: v.mediaId } : {}) : {}),
      ...(v.kind === 'NOTE' && (!id || changedBody) ? { body } : {}),
    };
    try {
      const saved = await save.mutateAsync({ id, body: payload });
      toast.success(id ? 'Saved' : 'Draft created');
      if (!id) navigate(`/content/materials/${saved.id}`, { replace: true });
      else item.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  return (
    <PermissionGate permission={id ? 'content.update' : 'content.create'} page>
      <Link to="/content/materials" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All materials
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? w.title.en || 'Untitled' : 'New study material'}</h1>
        {item.data ? <ContentStatusBadge status={item.data.status} scheduledAt={item.data.scheduledAt} /> : null}
        {item.data ? <Badge variant="outline">Version {item.data.currentVersion}</Badge> : null}
        {item.data ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <VersionHistory kind="materials" id={item.data.id} />
            <WorkflowActions kind="materials" item={item.data} disabled={form.formState.isDirty} onDeleted={() => navigate("/content/materials")} />
          </div>
        ) : null}
      </div>

      <FormShell form={form} draftKey={`material:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save changes' : 'Create draft'}>
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <Card className="grid gap-4 p-5">
            <LocalizedTabs filled={{ en: Boolean(w.title.en), ml: Boolean(w.title.ml), hi: Boolean(w.title.hi) }}>
              {(l) => (
                <div className="grid gap-4">
                  {l !== 'en' ? (
                    <div>
                      <AutoTranslateButton
                        to={l}
                        hasExisting={Boolean(w.title[l] || w.description[l] || w.body[l])}
                        fields={[
                          { english: w.title.en, fill: (t) => form.setValue(`title.${l}`, t, { shouldDirty: true, shouldValidate: true }) },
                          { english: w.description.en, fill: (t) => form.setValue(`description.${l}`, t, { shouldDirty: true }) },
                          ...(w.kind === 'NOTE' ? [{ english: w.body.en, fill: (t: string) => form.setValue(`body.${l}`, t, { shouldDirty: true, shouldValidate: true }) }] : []),
                        ]}
                      />
                    </div>
                  ) : null}
                  <div className="grid gap-1.5">
                    <Label htmlFor={`mtitle-${l}`}>Title</Label>
                    <Input id={`mtitle-${l}`} {...form.register(`title.${l}`)} />
                    {errors.title?.[l] ? <p className="text-xs text-destructive">{errors.title[l]?.message}</p> : null}
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`mdesc-${l}`}>Short description</Label>
                    <Textarea id={`mdesc-${l}`} rows={2} {...form.register(`description.${l}`)} />
                  </div>
                  {w.kind === 'NOTE' ? (
                    <div className="grid gap-1.5">
                      <Label>Note</Label>
                      <Controller
                        control={form.control}
                        name={`body.${l}`}
                        render={({ field }) => <RichTextEditor label={`Note (${l})`} value={field.value} onChange={field.onChange} />}
                      />
                      {errors.body?.[l] ? <p className="text-xs text-destructive">{errors.body[l]?.message}</p> : null}
                    </div>
                  ) : null}
                </div>
              )}
            </LocalizedTabs>

            {FILE_KINDS.includes(w.kind) ? (
              <div className="grid gap-2">
                <Label htmlFor="material-file">File</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button asChild variant="outline" size="sm" disabled={uploading}>
                    <label htmlFor="material-file" className="cursor-pointer">
                      {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />} {media ? 'Replace file' : 'Upload file'}
                    </label>
                  </Button>
                  <input
                    id="material-file"
                    type="file"
                    className="sr-only"
                    accept={acceptFor(w.kind)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                      e.target.value = '';
                    }}
                  />
                  {media ? (
                    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                      <FileIcon className="size-4" /> {media.originalName ?? media.mimeType}
                    </span>
                  ) : null}
                </div>
                {errors.mediaId ? <p className="text-xs text-destructive">{errors.mediaId.message}</p> : null}
                <Preview media={media} />
              </div>
            ) : null}

            {w.kind === 'INTERACTIVE' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="interactiveUrl">Activity link</Label>
                <Input id="interactiveUrl" placeholder="https://…" {...form.register('interactiveUrl')} />
                {errors.interactiveUrl ? <p className="text-xs text-destructive">{errors.interactiveUrl.message}</p> : null}
              </div>
            ) : null}
            {w.kind === 'CONCEPT_MAP' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="conceptMapText">Concept map JSON (or upload an image above)</Label>
                <Textarea id="conceptMapText" rows={8} className="font-mono text-xs" {...form.register('conceptMapText')} />
                {errors.conceptMapText ? <p className="text-xs text-destructive">{errors.conceptMapText.message}</p> : null}
              </div>
            ) : null}
          </Card>

          <div className="grid content-start gap-4">
            <Card className="grid gap-3 p-5">
              <p className="font-semibold">Settings</p>
              <div className="grid gap-1.5">
                <Label htmlFor="mkind">Type</Label>
                <Controller
                  control={form.control}
                  name="kind"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="mkind">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MATERIAL_KINDS.map(([k, label]) => (
                          <SelectItem key={k} value={k}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="mslug">Slug</Label>
                <Input id="mslug" placeholder="Filled from the title" {...form.register('slug')} />
                {errors.slug ? <p className="text-xs text-destructive">{errors.slug.message}</p> : null}
              </div>
              <Controller
                control={form.control}
                name="tax"
                render={({ field }) => <TaxonomyPicker value={field.value} onChange={field.onChange} error={errors.tax?.message} wholeExam={w.kind === 'QUESTION_PAPER'} />}
              />
              {w.kind === 'QUESTION_PAPER' ? (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor="mpaperType">Paper</Label>
                    <Controller
                      control={form.control}
                      name="paperType"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger id="mpaperType">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="PREVIOUS">Previous year paper</SelectItem>
                            <SelectItem value="MODEL">Model paper</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="mpaperYear">Year</Label>
                    <Input id="mpaperYear" inputMode="numeric" placeholder="2025" {...form.register('paperYear')} />
                    {errors.paperYear ? <p className="text-xs text-destructive">{errors.paperYear.message}</p> : null}
                  </div>
                </>
              ) : null}
              {w.kind === 'VIDEO' ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="durationMin">Length (minutes)</Label>
                  <Input id="durationMin" inputMode="numeric" {...form.register('durationMin')} />
                </div>
              ) : null}
              <Controller
                control={form.control}
                name="isPremium"
                render={({ field }) => (
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} /> Premium only
                  </label>
                )}
              />
            </Card>
          </div>
        </div>
      </FormShell>
    </PermissionGate>
  );
}

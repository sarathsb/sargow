import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormShell } from '@/components/common/FormShell';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { PermissionGate } from '@/components/common/PermissionGate';
import { RichTextEditor } from '@/components/common/RichTextEditor';
import { ErrorState } from '@/components/common/states';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { cleanLocalized, type ContentItem, type Localized, useBlogLikes, useContentItem, useSaveContent } from '../api';
import { AutoTranslateButton, ContentStatusBadge, VersionHistory, WorkflowActions } from '../components';
import { ContentListPage, LANG_OPTIONS } from '../ContentListPage';

type Blog = ContentItem & {
  slug: string;
  excerpt: Localized | null;
  body: Localized;
  locale: string;
  featuredImage: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  _count?: { likes: number; comments: number };
};

export function BlogListPage() {
  return (
    <ContentListPage<Blog>
      kind="blogs"
      title="Blogs & articles"
      description="Write once in English, add Malayalam and Hindi, then send for review."
      newPath="/content/blogs/new"
      editPath={(r) => `/content/blogs/${r.id}`}
      extraColumns={[
        { id: 'likes', header: 'Likes', accessorFn: (r) => r._count?.likes ?? 0, meta: { label: 'Likes' }, cell: ({ row }) => <span className="tabular">{row.original._count?.likes ?? 0}</span> },
        { id: 'comments', header: 'Comments', accessorFn: (r) => r._count?.comments ?? 0, meta: { label: 'Comments' }, cell: ({ row }) => <span className="tabular">{row.original._count?.comments ?? 0}</span> },
      ]}
    />
  );
}

const loc = z.object({ en: z.string(), ml: z.string(), hi: z.string() });
const schema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase words joined by dashes, e.g. kerala-psc-tips').max(120),
  locale: z.enum(['en', 'ml', 'hi']),
  title: loc.refine((v) => v.en.trim().length > 0, { message: 'English title is required', path: ['en'] }),
  excerpt: loc,
  body: loc.refine((v) => v.en.replace(/<[^>]+>/g, '').trim().length > 0, { message: 'Write the English article', path: ['en'] }),
  featuredImage: z.union([z.literal(''), z.url('Use a full https:// link')]),
  seoTitle: z.string().max(70, 'Keep it under 70 characters'),
  seoDescription: z.string().max(170, 'Keep it under 170 characters'),
  canonicalUrl: z.union([z.literal(''), z.url().startsWith('https://', 'Must start with https://')]),
});
type Values = z.infer<typeof schema>;

const empty = (): Values => ({
  slug: '',
  locale: 'en',
  title: { en: '', ml: '', hi: '' },
  excerpt: { en: '', ml: '', hi: '' },
  body: { en: '', ml: '', hi: '' },
  featuredImage: '',
  seoTitle: '',
  seoDescription: '',
  canonicalUrl: '',
});
const full = (v: Localized | null | undefined) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });

export function BlogEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const blog = useContentItem<Blog>('blogs', id);
  const save = useSaveContent<Record<string, unknown>>('/admin/blogs', 'blogs');
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty() });
  const { errors } = form.formState;

  useEffect(() => {
    if (!blog.data) return;
    const b = blog.data;
    form.reset({
      slug: b.slug,
      locale: (b.locale as Values['locale']) ?? 'en',
      title: full(b.title),
      excerpt: full(b.excerpt),
      body: full(b.body),
      featuredImage: b.featuredImage ?? '',
      seoTitle: b.seoTitle ?? '',
      seoDescription: b.seoDescription ?? '',
      canonicalUrl: b.canonicalUrl ?? '',
    });
  }, [blog.data, form]);

  if (id && blog.isPending) return <Skeleton className="h-96" />;
  if (id && blog.isError) return <ErrorState error={blog.error} onRetry={() => blog.refetch()} />;

  const w = form.watch();
  const onSubmit = async (v: Values) => {
    const excerpt = cleanLocalized(v.excerpt);
    const body = {
      // The address is fixed once created; the update API does not take it.
      ...(id ? {} : { slug: v.slug }),
      locale: v.locale,
      title: cleanLocalized(v.title),
      body: cleanLocalized(v.body),
      ...(Object.keys(excerpt).length ? { excerpt } : id ? { excerpt: null } : {}),
      featuredImage: v.featuredImage || undefined,
      seoTitle: v.seoTitle || (id ? null : undefined),
      seoDescription: v.seoDescription || (id ? null : undefined),
      canonicalUrl: v.canonicalUrl || (id ? null : undefined),
    };
    try {
      const saved = await save.mutateAsync({ id, body });
      toast.success(id ? 'Saved' : 'Draft created');
      if (!id) navigate(`/content/blogs/${saved.id}`, { replace: true });
      else blog.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  return (
    <PermissionGate permission={id ? 'content.update' : 'content.create'} page>
      <Link to="/content/blogs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All articles
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? w.title.en || 'Untitled' : 'New article'}</h1>
        {blog.data ? <ContentStatusBadge status={blog.data.status} scheduledAt={blog.data.scheduledAt} /> : null}
        {blog.data ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <VersionHistory kind="blogs" id={blog.data.id} />
            <WorkflowActions kind="blogs" item={blog.data} disabled={form.formState.isDirty} onDeleted={() => navigate("/content/blogs")} />
          </div>
        ) : null}
      </div>
      {blog.data && form.formState.isDirty ? (
        <p className="mb-3 text-xs text-muted-foreground">Save your changes before changing the status.</p>
      ) : null}

      <FormShell form={form} draftKey={`blog:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save changes' : 'Create draft'}>
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <Card className="p-5">
            <LocalizedTabs filled={{ en: Boolean(w.title.en && w.body.en), ml: Boolean(w.title.ml && w.body.ml), hi: Boolean(w.title.hi && w.body.hi) }}>
              {(l) => (
                <div className="grid gap-4">
                  {l !== 'en' ? (
                    <div>
                      <AutoTranslateButton
                        to={l}
                        hasExisting={Boolean(w.title[l] || w.excerpt[l] || w.body[l])}
                        fields={[
                          { english: w.title.en, fill: (t) => form.setValue(`title.${l}`, t, { shouldDirty: true, shouldValidate: true }) },
                          { english: w.excerpt.en, fill: (t) => form.setValue(`excerpt.${l}`, t, { shouldDirty: true }) },
                          { english: w.body.en, fill: (t) => form.setValue(`body.${l}`, t, { shouldDirty: true, shouldValidate: true }) },
                        ]}
                      />
                    </div>
                  ) : null}
                  <div className="grid gap-1.5">
                    <Label htmlFor={`title-${l}`}>Title</Label>
                    <Input id={`title-${l}`} aria-invalid={Boolean(errors.title?.[l])} {...form.register(`title.${l}`)} />
                    {errors.title?.[l] ? <p className="text-xs text-destructive">{errors.title[l]?.message}</p> : null}
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`excerpt-${l}`}>Summary</Label>
                    <Textarea id={`excerpt-${l}`} rows={2} {...form.register(`excerpt.${l}`)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Article</Label>
                    <Controller
                      control={form.control}
                      name={`body.${l}`}
                      render={({ field }) => (
                        <RichTextEditor label={`Article (${l})`} value={field.value} onChange={(html) => field.onChange(html)} />
                      )}
                    />
                    {errors.body?.[l] ? <p className="text-xs text-destructive">{errors.body[l]?.message}</p> : null}
                  </div>
                </div>
              )}
            </LocalizedTabs>
          </Card>

          <div className="grid content-start gap-4">
            {id ? <LikesCard id={id} /> : null}
            <Card className="grid gap-3 p-5">
              <p className="font-semibold">Settings</p>
              <div className="grid gap-1.5">
                <Label htmlFor="slug">Slug</Label>
                <Input id="slug" aria-invalid={Boolean(errors.slug)} {...form.register('slug')} />
                {errors.slug ? <p className="text-xs text-destructive">{errors.slug.message}</p> : null}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="locale">Main language</Label>
                <Controller
                  control={form.control}
                  name="locale"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="locale">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LANG_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="featuredImage">Cover image link</Label>
                <Input id="featuredImage" placeholder="https://…" {...form.register('featuredImage')} />
                {errors.featuredImage ? <p className="text-xs text-destructive">{errors.featuredImage.message}</p> : null}
                {w.featuredImage && !errors.featuredImage ? (
                  <img src={w.featuredImage} alt="" className="mt-1 aspect-video w-full rounded-md border object-cover" />
                ) : null}
              </div>
            </Card>

            <Card className="grid gap-3 p-5">
              <p className="font-semibold">Search (SEO)</p>
              <div className="grid gap-1.5">
                <Label htmlFor="seoTitle">Search title</Label>
                <Input id="seoTitle" maxLength={70} {...form.register('seoTitle')} />
                <p className="text-xs text-muted-foreground">{w.seoTitle.length}/60 recommended</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="seoDescription">Search description</Label>
                <Textarea id="seoDescription" rows={3} maxLength={170} {...form.register('seoDescription')} />
                <p className="text-xs text-muted-foreground">{w.seoDescription.length}/155 recommended</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="canonicalUrl">Canonical link</Label>
                <Input id="canonicalUrl" placeholder="https://…" {...form.register('canonicalUrl')} />
                {errors.canonicalUrl ? <p className="text-xs text-destructive">{errors.canonicalUrl.message}</p> : null}
              </div>
              <div className="rounded-md border bg-background p-3" aria-label="Search result preview">
                <p className="truncate text-xs text-muted-foreground">sargow.in › blog › {w.slug || 'your-slug'}</p>
                <p className="truncate text-base text-primary">{w.seoTitle || w.title.en || 'Article title'}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {w.seoDescription || w.excerpt.en || 'Add a search description so people know what they will read.'}
                </p>
              </div>
            </Card>
          </div>
        </div>
      </FormShell>
    </PermissionGate>
  );
}

function LikesCard({ id }: { id: string }) {
  const likes = useBlogLikes(id);
  return (
    <Card className="grid gap-2 p-5">
      <p className="font-semibold">Likes {likes.data ? `(${likes.data.total})` : ''}</p>
      {likes.isPending ? (
        <Skeleton className="h-16" />
      ) : likes.isError ? (
        <p className="text-sm text-destructive">Could not load likes.</p>
      ) : !likes.data.items.length ? (
        <p className="text-sm text-muted-foreground">No likes yet.</p>
      ) : (
        <ul className="max-h-56 divide-y overflow-auto text-sm">
          {likes.data.items.map((l) => (
            <li key={l.userId} className="flex justify-between gap-2 py-1.5">
              <span className="truncate">{l.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(l.likedAt).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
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
import { TaxonomyPicker } from '../../content-admin/TaxonomyPicker';
import { createQuestion, getQuestion, type QuestionPayload, updateQuestion } from '../api';
import { DuplicatesPanel } from '../components/DuplicatesPanel';

const loc = z.object({ en: z.string().max(5000), ml: z.string().max(5000), hi: z.string().max(5000) });
const schema = z
  .object({
    type: z.enum(['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE']),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
    locale: z.enum(['en', 'ml', 'hi']),
    stem: loc.refine((v) => v.en.trim().length > 0, { message: 'Write the question in English', path: ['en'] }),
    explanation: loc,
    options: z
      .array(z.object({ text: loc, isCorrect: z.boolean() }))
      .min(2, 'Add at least two options')
      .max(6, 'At most six options'),
    tax: z.object({ examId: z.string(), subjectId: z.string(), topicId: z.string() }),
    year: z.string().regex(/^(\d{4})?$/, 'Four-digit year'),
    source: z.string().max(200),
    paperCode: z.string().max(64),
    paperQuestionNo: z.string().regex(/^([1-9]\d*)?$/, 'A question number from 1'),
    examDate: z.string(),
    keyStatus: z.enum(['', 'PROVISIONAL', 'FINAL']),
    paperUrl: z.string().regex(/^(https:\/\/\S+)?$/, 'Use an https:// link'),
    keyUrl: z.string().regex(/^(https:\/\/\S+)?$/, 'Use an https:// link'),
    tags: z.string().max(500),
    isPremium: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.tax.examId) ctx.addIssue({ code: 'custom', path: ['tax'], message: 'Choose a class or exam' });
    v.options.forEach((o, i) => {
      if (!o.text.en.trim()) ctx.addIssue({ code: 'custom', path: ['options', i, 'text', 'en'], message: 'English text needed' });
      (['ml', 'hi'] as const).forEach((l) => {
        if (v.stem[l].trim() && !o.text[l].trim()) {
          ctx.addIssue({ code: 'custom', path: ['options', i, 'text', l], message: `Add this option in ${l === 'ml' ? 'Malayalam' : 'Hindi'} too` });
        }
      });
    });
    const correct = v.options.filter((o) => o.isCorrect).length;
    if (v.type === 'MULTIPLE_CORRECT' ? correct < 1 : correct !== 1) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: v.type === 'MULTIPLE_CORRECT' ? 'Mark at least one correct option' : 'Mark exactly one correct option' });
    }
  });
type Values = z.infer<typeof schema>;
type L = { en: string; ml?: string; hi?: string } | null | undefined;
const full = (v: L) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });
const clean = (v: { en: string; ml: string; hi: string }) =>
  ({ en: v.en.trim(), ...(v.ml.trim() ? { ml: v.ml.trim() } : {}), ...(v.hi.trim() ? { hi: v.hi.trim() } : {}) });
const KEYS = 'ABCDEF';

export function QuestionFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['admin', 'questions', id], queryFn: () => getQuestion(id!), enabled: Boolean(id) });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: 'MCQ', difficulty: 'MEDIUM', locale: 'en', stem: full(null), explanation: full(null),
      options: Array.from({ length: 4 }, () => ({ text: full(null), isCorrect: false })),
      tax: { examId: '', subjectId: '', topicId: '' }, year: '', source: '', tags: '', isPremium: false,
      paperCode: '', paperQuestionNo: '', examDate: '', keyStatus: '', paperUrl: '', keyUrl: '',
    },
  });
  const options = useFieldArray({ control: form.control, name: 'options' });
  const { errors } = form.formState;

  useEffect(() => {
    const d = q.data;
    if (!d) return;
    form.reset({
      type: (['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE'].includes(d.type) ? d.type : 'MCQ') as Values['type'],
      difficulty: d.difficulty as Values['difficulty'],
      locale: (d.locale as Values['locale']) ?? 'en',
      stem: full(d.stem),
      explanation: full(d.explanation),
      options: d.options.map((o) => ({ text: full(o.text), isCorrect: o.isCorrect })),
      tax: { examId: d.examId, subjectId: d.subjectId ?? '', topicId: d.topicId ?? '' },
      year: d.year ? String(d.year) : '',
      source: d.source ?? '',
      paperCode: d.paperCode ?? '',
      paperQuestionNo: d.paperQuestionNo ? String(d.paperQuestionNo) : '',
      examDate: d.examDate?.slice(0, 10) ?? '',
      keyStatus: d.keyStatus ?? '',
      paperUrl: d.paperUrl ?? '',
      keyUrl: d.keyUrl ?? '',
      tags: (d.tags ?? []).map((t) => t.tag.name.en).join(', '),
      isPremium: d.isPremium,
    });
  }, [q.data, form]);

  if (id && q.isPending) return <Skeleton className="h-96" />;
  if (id && q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const locked = q.data && (q.data.status === 'PUBLISHED' || q.data.status === 'RETIRED');
  const w = form.watch();

  const onSubmit = async (v: Values) => {
    const explanation = clean(v.explanation);
    const payload: QuestionPayload = {
      examId: v.tax.examId,
      subjectId: v.tax.subjectId || undefined,
      topicId: v.tax.topicId || undefined,
      type: v.type,
      difficulty: v.difficulty,
      locale: v.locale,
      stem: clean(v.stem),
      ...(explanation.en ? { explanation } : {}),
      year: v.year ? Number(v.year) : undefined,
      source: v.source.trim() || undefined,
      paperCode: v.paperCode.trim() || null,
      paperQuestionNo: v.paperQuestionNo ? Number(v.paperQuestionNo) : null,
      examDate: v.examDate || null,
      keyStatus: v.keyStatus || null,
      paperUrl: v.paperUrl.trim() || null,
      keyUrl: v.keyUrl.trim() || null,
      isPremium: v.isPremium,
      options: v.options.map((o, i) => ({ key: KEYS[i], text: clean(o.text), isCorrect: o.isCorrect, sortOrder: i + 1 })),
      tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean),
    };
    try {
      const saved = id ? await updateQuestion(id, payload) : await createQuestion(payload);
      toast.success(id ? 'Question saved' : 'Question created as a draft');
      navigate(`/content/questions/${saved.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  const setType = (t: Values['type']) => {
    form.setValue('type', t, { shouldDirty: true });
    if (t === 'TRUE_FALSE') {
      options.replace([
        { text: { en: 'True', ml: 'ശരി', hi: 'सही' }, isCorrect: false },
        { text: { en: 'False', ml: 'തെറ്റ്', hi: 'गलत' }, isCorrect: false },
      ]);
    }
  };

  return (
    <PermissionGate permission={id ? 'question.update' : 'question.create'} page>
      <Link to={id ? `/content/questions/${id}` : '/content/questions'} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Back
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? 'Edit question' : 'New question'}</h1>
        {q.data ? <Badge variant="secondary">{q.data.status.toLowerCase()}</Badge> : null}
      </div>
      {locked ? (
        <p className="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          Published questions can't be edited. Unpublish it first, from the question page.
        </p>
      ) : null}

      <FormShell form={form} draftKey={`question:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save changes' : 'Create draft'}>
        <fieldset disabled={Boolean(locked)} className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <Card className="grid gap-4 p-5">
            <LocalizedTabs filled={{ en: Boolean(w.stem.en), ml: Boolean(w.stem.ml), hi: Boolean(w.stem.hi) }}>
              {(l) => (
                <div className="grid gap-4">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`stem-${l}`}>Question</Label>
                    <Textarea id={`stem-${l}`} rows={3} aria-invalid={Boolean(errors.stem?.[l])} {...form.register(`stem.${l}`)} />
                    {errors.stem?.[l] ? <p className="text-xs text-destructive">{errors.stem[l]?.message}</p> : null}
                  </div>
                  <div className="grid gap-2">
                    <Label>Options (tick the correct {w.type === 'MULTIPLE_CORRECT' ? 'ones' : 'one'})</Label>
                    {options.fields.map((f, i) => (
                      <div key={f.id} className="flex items-start gap-2">
                        <Controller
                          control={form.control}
                          name={`options.${i}.isCorrect`}
                          render={({ field }) => (
                            <Checkbox
                              className="mt-2.5"
                              aria-label={`Option ${KEYS[i]} is correct`}
                              checked={field.value}
                              onCheckedChange={(c) => {
                                if (w.type !== 'MULTIPLE_CORRECT' && c) {
                                  w.options.forEach((_, j) => j !== i && form.setValue(`options.${j}.isCorrect`, false, { shouldDirty: true }));
                                }
                                field.onChange(Boolean(c));
                              }}
                            />
                          )}
                        />
                        <span className="mt-2 w-5 text-sm font-bold text-muted-foreground">{KEYS[i]}</span>
                        <div className="flex-1">
                          <Input aria-label={`Option ${KEYS[i]} (${l})`} {...form.register(`options.${i}.text.${l}`)} readOnly={w.type === 'TRUE_FALSE'} />
                          {errors.options?.[i]?.text?.[l] ? <p className="mt-1 text-xs text-destructive">{errors.options[i]?.text?.[l]?.message}</p> : null}
                        </div>
                        {w.type !== 'TRUE_FALSE' ? (
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove option ${KEYS[i]}`} disabled={options.fields.length <= 2} onClick={() => options.remove(i)}>
                            <Trash2Icon />
                          </Button>
                        ) : null}
                      </div>
                    ))}
                    {errors.options?.root?.message || errors.options?.message ? (
                      <p className="text-xs text-destructive">{errors.options?.root?.message ?? errors.options?.message}</p>
                    ) : null}
                    {w.type !== 'TRUE_FALSE' && options.fields.length < 6 ? (
                      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => options.append({ text: full(null), isCorrect: false })}>
                        <PlusIcon /> Add option
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`expl-${l}`}>Explanation (shown after answering)</Label>
                    <Textarea id={`expl-${l}`} rows={3} {...form.register(`explanation.${l}`)} />
                  </div>
                </div>
              )}
            </LocalizedTabs>
          </Card>

          <div className="grid content-start gap-4">
            <Card className="grid gap-3 p-5">
              <p className="font-semibold">Details</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="qtype">Type</Label>
                  <Select value={w.type} onValueChange={(v) => setType(v as Values['type'])}>
                    <SelectTrigger id="qtype"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MCQ">Single answer</SelectItem>
                      <SelectItem value="MULTIPLE_CORRECT">Multiple answers</SelectItem>
                      <SelectItem value="TRUE_FALSE">True / false</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="qdiff">Difficulty</Label>
                  <Controller
                    control={form.control}
                    name="difficulty"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="qdiff"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EASY">Easy</SelectItem>
                          <SelectItem value="MEDIUM">Medium</SelectItem>
                          <SelectItem value="HARD">Hard</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>
              <Controller control={form.control} name="tax" render={({ field }) => <TaxonomyPicker value={field.value} onChange={field.onChange} error={errors.tax?.message} />} />
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="qyear">Year asked</Label>
                  <Input id="qyear" inputMode="numeric" placeholder="e.g. 2023" {...form.register('year')} />
                  {errors.year ? <p className="text-xs text-destructive">{errors.year.message}</p> : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="qlocale">Main language</Label>
                  <Controller
                    control={form.control}
                    name="locale"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="qlocale"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="en">English</SelectItem>
                          <SelectItem value="ml">Malayalam</SelectItem>
                          <SelectItem value="hi">Hindi</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="qsource">Source</Label>
                <Input id="qsource" placeholder="e.g. Kerala PSC LDC 2023, paper 2" {...form.register('source')} />
              </div>
              <fieldset className="grid gap-3">
                <legend className="mb-2 text-sm font-semibold">Past paper (optional)</legend>
                {(
                  [
                    ['paperCode', 'Paper code', 'text'],
                    ['paperQuestionNo', 'Question number', 'number'],
                    ['examDate', 'Exam date', 'date'],
                    ['paperUrl', 'Question paper link', 'url'],
                    ['keyUrl', 'Answer key link', 'url'],
                  ] as const
                ).map(([name, label, type]) => (
                  <div key={name} className="grid gap-1.5">
                    <Label htmlFor={`q-${name}`}>{label}</Label>
                    <Input id={`q-${name}`} type={type} {...form.register(name)} />
                    {errors[name] ? <p className="text-sm text-destructive">{errors[name]?.message}</p> : null}
                  </div>
                ))}
                <div className="grid gap-1.5">
                  <Label htmlFor="q-keyStatus">Answer key</Label>
                  <select id="q-keyStatus" className="h-9 rounded-md border bg-background px-3 text-sm" {...form.register('keyStatus')}>
                    <option value="">Not stated</option>
                    <option value="PROVISIONAL">Provisional</option>
                    <option value="FINAL">Final</option>
                  </select>
                </div>
              </fieldset>
              <div className="grid gap-1.5">
                <Label htmlFor="qtags">Tags (comma separated)</Label>
                <Input id="qtags" {...form.register('tags')} />
              </div>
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
            {id ? <DuplicatesPanel id={id} /> : null}
          </div>
        </fieldset>
      </FormShell>
    </PermissionGate>
  );
}

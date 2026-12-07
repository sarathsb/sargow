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

const OPTION_TYPES = ['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE'] as const;
const TYPES = [...OPTION_TYPES, 'NUMERIC', 'FILL_BLANK', 'SHORT_ANSWER', 'LONG_ANSWER'] as const;
const isTyped = (t: string) => t === 'NUMERIC' || t === 'FILL_BLANK';
const isWritten = (t: string) => t === 'SHORT_ANSWER' || t === 'LONG_ANSWER';
/** No options: the learner types or writes the answer. */
const noOptions = (t: string) => isTyped(t) || isWritten(t);
/** Accepted answers: one per line. */
const acceptedOf = (text: string) => text.split('\n').map((a) => a.trim()).filter(Boolean);
const loc = z.object({ en: z.string().max(5000), ml: z.string().max(5000), hi: z.string().max(5000) });
const schema = z
  .object({
    type: z.enum(TYPES),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
    locale: z.enum(['en', 'ml', 'hi']),
    stem: loc.refine((v) => v.en.trim().length > 0, { message: 'Write the question in English', path: ['en'] }),
    explanation: loc,
    options: z.array(z.object({ text: loc, isCorrect: z.boolean() })).max(6, 'At most six options'),
    answer: z.string().max(2000),
    model: loc,
    points: z.array(z.object({ text: loc })).max(10, 'At most 10 marking points'),
    tolerance: z.string(),
    unit: z.string().max(20),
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
    if (v.type === 'NUMERIC') {
      if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(v.answer.trim().replace(/,/g, ''))) {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: 'Enter the answer as a number, e.g. 42 or 3.5' });
      }
      if (v.tolerance.trim() && !(Number(v.tolerance) >= 0)) {
        ctx.addIssue({ code: 'custom', path: ['tolerance'], message: 'Zero or a positive number' });
      }
      return;
    }
    if (isWritten(v.type)) {
      if (!v.model.en.trim()) ctx.addIssue({ code: 'custom', path: ['model', 'en'], message: 'Write the model answer in English' });
      if (!v.points.length) ctx.addIssue({ code: 'custom', path: ['points'], message: 'Add at least one marking point' });
      v.points.forEach((p, i) => {
        if (!p.text.en.trim()) ctx.addIssue({ code: 'custom', path: ['points', i, 'text', 'en'], message: 'English text needed' });
        (['en', 'ml', 'hi'] as const).forEach((l) => {
          if (p.text[l].length > 300) ctx.addIssue({ code: 'custom', path: ['points', i, 'text', l], message: 'At most 300 characters' });
        });
      });
      return;
    }
    if (v.type === 'FILL_BLANK') {
      const accepted = acceptedOf(v.answer);
      if (!accepted.length) ctx.addIssue({ code: 'custom', path: ['answer'], message: 'Add at least one accepted answer' });
      else if (accepted.length > 10) ctx.addIssue({ code: 'custom', path: ['answer'], message: 'At most 10 accepted answers' });
      else if (accepted.some((a) => a.length > 200)) ctx.addIssue({ code: 'custom', path: ['answer'], message: 'Each answer is at most 200 characters' });
      return;
    }
    if (v.options.length < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Add at least two options' });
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
      answer: '', tolerance: '', unit: '', model: full(null), points: [],
      tax: { examId: '', subjectId: '', topicId: '' }, year: '', source: '', tags: '', isPremium: false,
      paperCode: '', paperQuestionNo: '', examDate: '', keyStatus: '', paperUrl: '', keyUrl: '',
    },
  });
  const options = useFieldArray({ control: form.control, name: 'options' });
  const points = useFieldArray({ control: form.control, name: 'points' });
  const { errors } = form.formState;

  useEffect(() => {
    const d = q.data;
    if (!d) return;
    form.reset({
      type: ((TYPES as readonly string[]).includes(d.type) ? d.type : 'MCQ') as Values['type'],
      difficulty: d.difficulty as Values['difficulty'],
      locale: (d.locale as Values['locale']) ?? 'en',
      stem: full(d.stem),
      explanation: full(d.explanation),
      options: d.options.map((o) => ({ text: full(o.text), isCorrect: o.isCorrect })),
      answer: d.answerSpec
        ? 'accepted' in d.answerSpec
          ? d.answerSpec.accepted.join('\n')
          : 'value' in d.answerSpec
            ? String(d.answerSpec.value)
            : ''
        : '',
      tolerance: d.answerSpec && 'value' in d.answerSpec && d.answerSpec.tolerance ? String(d.answerSpec.tolerance) : '',
      unit: d.answerSpec && 'value' in d.answerSpec ? (d.answerSpec.unit ?? '') : '',
      model: full(d.answerSpec && 'model' in d.answerSpec ? d.answerSpec.model : null),
      points: d.answerSpec && 'points' in d.answerSpec ? d.answerSpec.points.map((p) => ({ text: full(p) })) : [],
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
      ...(v.type === 'NUMERIC'
        ? {
            options: [],
            answerSpec: {
              value: Number(v.answer.trim().replace(/,/g, '')),
              tolerance: v.tolerance.trim() ? Number(v.tolerance) : 0,
              ...(v.unit.trim() ? { unit: v.unit.trim() } : {}),
            },
          }
        : v.type === 'FILL_BLANK'
          ? { options: [], answerSpec: { accepted: acceptedOf(v.answer) } }
          : isWritten(v.type)
            ? { options: [], answerSpec: { model: clean(v.model), points: v.points.map((p) => clean(p.text)) } }
          : {
              options: v.options.map((o, i) => ({ key: KEYS[i], text: clean(o.text), isCorrect: o.isCorrect, sortOrder: i + 1 })),
            }),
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
    if (!noOptions(t) && options.fields.length < 2) {
      options.replace(Array.from({ length: 4 }, () => ({ text: full(null), isCorrect: false })));
    }
    if (noOptions(t)) options.replace([]);
    if (isWritten(t) && !points.fields.length) points.replace([{ text: full(null) }]);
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
                  {isWritten(w.type) ? (
                    <div className="grid gap-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor={`model-${l}`}>Model answer (shown after the learner writes)</Label>
                        <Textarea id={`model-${l}`} rows={w.type === 'LONG_ANSWER' ? 6 : 3} aria-invalid={Boolean(errors.model?.[l])} {...form.register(`model.${l}`)} />
                        {errors.model?.[l] ? <p className="text-xs text-destructive">{errors.model[l]?.message}</p> : null}
                      </div>
                      <div className="grid gap-2">
                        <Label>Marking points (the learner ticks the ones they covered)</Label>
                        {points.fields.map((f, i) => (
                          <div key={f.id} className="flex items-start gap-2">
                            <span className="mt-2 w-5 text-sm font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                            <div className="flex-1">
                              <Input aria-label={`Marking point ${i + 1} (${l})`} {...form.register(`points.${i}.text.${l}`)} />
                              {errors.points?.[i]?.text?.[l] ? <p className="mt-1 text-xs text-destructive">{errors.points[i]?.text?.[l]?.message}</p> : null}
                            </div>
                            <Button variant="ghost" size="icon-sm" aria-label={`Remove marking point ${i + 1}`} disabled={points.fields.length <= 1} onClick={() => points.remove(i)}>
                              <Trash2Icon />
                            </Button>
                          </div>
                        ))}
                        {errors.points?.root?.message || errors.points?.message ? (
                          <p className="text-xs text-destructive">{errors.points?.root?.message ?? errors.points?.message}</p>
                        ) : null}
                        {points.fields.length < 10 ? (
                          <Button variant="outline" size="sm" className="justify-self-start" onClick={() => points.append({ text: full(null) })}>
                            <PlusIcon /> Add marking point
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  {noOptions(w.type) ? null : (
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
                  )}
                  <div className="grid gap-1.5">
                    <Label htmlFor={`expl-${l}`}>Explanation (shown after answering)</Label>
                    <Textarea id={`expl-${l}`} rows={3} {...form.register(`explanation.${l}`)} />
                  </div>
                </div>
              )}
            </LocalizedTabs>
            {w.type === 'NUMERIC' ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="q-answer">Correct number</Label>
                  <Input id="q-answer" inputMode="decimal" placeholder="e.g. 42" aria-invalid={Boolean(errors.answer)} {...form.register('answer')} />
                  {errors.answer ? <p className="text-xs text-destructive">{errors.answer.message}</p> : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="q-tolerance">Allowed difference (±)</Label>
                  <Input id="q-tolerance" inputMode="decimal" placeholder="0 = exact" {...form.register('tolerance')} />
                  {errors.tolerance ? <p className="text-xs text-destructive">{errors.tolerance.message}</p> : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="q-unit">Unit (shown in review)</Label>
                  <Input id="q-unit" placeholder="e.g. cm" {...form.register('unit')} />
                </div>
              </div>
            ) : null}
            {w.type === 'FILL_BLANK' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="q-answer">Accepted answers, one per line (any language)</Label>
                <Textarea id="q-answer" rows={3} placeholder={'Thiruvananthapuram\nTrivandrum'} aria-invalid={Boolean(errors.answer)} {...form.register('answer')} />
                <p className="text-xs text-muted-foreground">Case, extra spaces and surrounding punctuation are ignored. The first line is shown as the answer in review.</p>
                {errors.answer ? <p className="text-xs text-destructive">{errors.answer.message}</p> : null}
              </div>
            ) : null}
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
                      <SelectItem value="NUMERIC">Number answer</SelectItem>
                      <SelectItem value="FILL_BLANK">Fill in the blank</SelectItem>
                      <SelectItem value="SHORT_ANSWER">Short written answer</SelectItem>
                      <SelectItem value="LONG_ANSWER">Long written answer</SelectItem>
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

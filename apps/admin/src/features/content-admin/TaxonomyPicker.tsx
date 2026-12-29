import { useQuery } from '@tanstack/react-query';
import { Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { localized } from '@/lib/utils';
import { taxonomy } from '../content/api';

export type TaxonomyValue = { examId: string; subjectId: string; topicId: string };

const ALL_SUBJECTS = '__all';

/**
 * Board/track → subject → chapter, the shared content tree.
 * `wholeExam` is for question papers: no chapter, and the subject is optional.
 */
export function TaxonomyPicker({
  value,
  onChange,
  error,
  wholeExam = false,
}: {
  value: TaxonomyValue;
  onChange: (v: TaxonomyValue) => void;
  error?: string;
  wholeExam?: boolean;
}) {
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 5 * 60_000 });
  const subjects = useQuery({
    queryKey: ['admin', 'taxonomy', 'subjects', value.examId],
    queryFn: () => taxonomy.subjects(value.examId),
    enabled: Boolean(value.examId),
    staleTime: 5 * 60_000,
  });
  const topics = useQuery({
    queryKey: ['admin', 'taxonomy', 'topics', value.subjectId],
    queryFn: () => taxonomy.topics(value.subjectId),
    enabled: Boolean(value.subjectId) && !wholeExam,
    staleTime: 5 * 60_000,
  });

  const pick = (
    id: string,
    label: string,
    v: string,
    items: Array<{ id: string; name: unknown }> | undefined,
    set: (id: string) => void,
    disabled: boolean,
  ) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={v || undefined} onValueChange={set} disabled={disabled}>
        <SelectTrigger id={id} aria-invalid={Boolean(error && !v)}>
          <SelectValue placeholder={disabled ? '—' : `Choose ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent>
          {(items ?? []).map((i) => (
            <SelectItem key={i.id} value={i.id}>
              {localized(i.name) || 'Untitled'}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="grid gap-3">
      {pick('tx-exam', 'Class or exam', value.examId, exams.data, (examId) => onChange({ examId, subjectId: '', topicId: '' }), false)}
      {pick(
        'tx-subject',
        'Subject',
        value.subjectId || (wholeExam && value.examId ? ALL_SUBJECTS : ''),
        wholeExam ? [{ id: ALL_SUBJECTS, name: 'All subjects' }, ...(subjects.data ?? [])] : subjects.data,
        (id) => onChange({ ...value, subjectId: id === ALL_SUBJECTS ? '' : id, topicId: '' }),
        !value.examId,
      )}
      {wholeExam ? null : pick('tx-topic', 'Chapter', value.topicId, topics.data, (topicId) => onChange({ ...value, topicId }), !value.subjectId)}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

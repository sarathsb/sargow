import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { FileUpIcon, PlusIcon, SendIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataTable } from '@/components/common/data-table/DataTable';
import { toApiQuery, useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/tabs';
import { api, toQuery, type Paged } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { timeAgo } from '@/lib/utils';
import { FilterSelect, LangDots } from '../../content-admin/ContentListPage';
import { bulkPublishQuestions } from '../api';
import type { Question } from '../types';

const STATUS_VARIANT: Record<string, 'secondary' | 'warning' | 'default' | 'success' | 'outline'> = {
  DRAFT: 'secondary',
  REVIEW: 'warning',
  APPROVED: 'default',
  PUBLISHED: 'success',
  RETIRED: 'outline',
};

export function QuestionListPage() {
  const navigate = useNavigate();
  const list = useListParams({ limit: 25 });
  const q = toApiQuery(list.params);
  const questions = useQuery({
    queryKey: ['admin', 'questions', 'list', q],
    queryFn: () => api<Paged<Question>>(`/admin/questions${toQuery(q)}`),
    placeholderData: keepPreviousData,
  });
  const exams = useQuery({
    queryKey: ['admin', 'taxonomy', 'exams'],
    queryFn: () => api<Array<{ id: string; name: { en: string } }>>('/admin/taxonomy/exams'),
    staleTime: 5 * 60_000,
  });
  const canCreate = usePermission('question.create');
  const canPublish = usePermission(['question.update', 'question.approve', 'question.publish']);
  const [pending, setPending] = useState<{ ids: string[]; clear: () => void } | null>(null);
  const queryClient = useQueryClient();
  const publish = useMutation({
    mutationFn: bulkPublishQuestions,
    onSuccess: ({ published, failed }) => {
      if (published) toast.success(`${published} published`);
      if (failed.length) toast.error(`${failed.length} not published: ${failed[0].message}`);
    },
    onError: (error) => toast.error(error.message),
    // A request that failed part-way may still have published some.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] }),
  });
  const f = list.params.filters;
  const queue = f.reported === 'true' ? 'reported' : f.status === 'REVIEW' ? 'review' : 'all';

  const columns = useMemo<ColumnDef<Question, unknown>[]>(
    () => [
      {
        id: 'stem',
        accessorFn: (r) => r.stem.en,
        header: 'Question',
        enableHiding: false,
        meta: { label: 'Question' },
        cell: ({ row }) => (
          <span className="block max-w-xl">
            <span className="line-clamp-2 font-medium">{row.original.stem.en}</span>
            <LangDots value={row.original.stem} />
            {row.original.openReportCount ? (
              <Badge variant="warning">
                {row.original.openReportCount} {row.original.openReportCount === 1 ? 'report' : 'reports'}
              </Badge>
            ) : null}
          </span>
        ),
      },
      {
        id: 'status',
        accessorFn: (r) => r.status,
        header: 'Status',
        meta: { label: 'Status', sortField: 'status' },
        cell: ({ row }) => <Badge variant={STATUS_VARIANT[row.original.status]}>{row.original.status.toLowerCase()}</Badge>,
      },
      {
        id: 'difficulty',
        accessorFn: (r) => r.difficulty,
        header: 'Difficulty',
        meta: { label: 'Difficulty', sortField: 'difficulty' },
        cell: ({ row }) => row.original.difficulty.toLowerCase(),
      },
      {
        id: 'chapter',
        accessorFn: (r) => r.topic?.name.en ?? r.subject?.name.en ?? '',
        header: 'Exam / chapter',
        meta: { label: 'Exam / chapter' },
        cell: ({ row }) => (
          <span className="block max-w-48 truncate text-sm">
            {row.original.exam?.name.en ?? '—'}
            <span className="block truncate text-xs text-muted-foreground">{row.original.topic?.name.en ?? row.original.subject?.name.en ?? ''}</span>
          </span>
        ),
      },
      { id: 'source', accessorFn: (r) => r.source ?? '', header: 'Source', meta: { label: 'Source' }, cell: ({ row }) => <span className="block max-w-40 truncate">{row.original.source ?? '—'}</span> },
      {
        id: 'updatedAt',
        accessorFn: (r) => r.updatedAt,
        header: 'Updated',
        meta: { label: 'Updated', sortField: 'updatedAt' },
        cell: ({ row }) => timeAgo(row.original.updatedAt),
      },
    ],
    [],
  );

  return (
    <PermissionGate permission="question.read" page>
      <PageHeader
        title="Question bank"
        description="Every MCQ by exam and chapter. Reviewers work from the review queue."
        actions={
          canCreate ? (
            <>
              <Button asChild variant="outline" size="sm">
                <Link to="/content/questions/import">
                  <FileUpIcon /> Import
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/content/questions/new">
                  <PlusIcon /> New question
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      <div className="mb-3">
        <Segmented
          label="Queue"
          value={queue}
          options={[
            { value: 'all', label: 'All questions' },
            { value: 'review', label: 'Review queue' },
            { value: 'reported', label: 'Reported' },
          ]}
          onChange={(v) => {
            list.setFilter('reported', v === 'reported' ? 'true' : null);
            list.setFilter('status', v === 'review' ? 'REVIEW' : null);
            if (v !== 'reported') list.setFilter('reportReason', null);
          }}
        />
      </div>
      <DataTable
        tableKey="questions"
        columns={columns}
        data={questions.data}
        isPending={questions.isPending}
        error={questions.error}
        onRetry={() => questions.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Search question text or source"
        onRowClick={(r) => navigate(r.status === 'REVIEW' ? `/content/questions/${r.id}/review` : `/content/questions/${r.id}`)}
        savedViews
        empty={{ title: 'No questions yet', description: 'Add one, or import a spreadsheet.' }}
        bulkActions={
          canPublish
            ? (rows, clear) => (
                <Button size="sm" disabled={publish.isPending} onClick={() => setPending({ ids: rows.map((r) => r.id), clear })}>
                  <SendIcon /> {publish.isPending ? 'Publishing…' : 'Publish'}
                </Button>
              )
            : undefined
        }
        filters={
          <>
            {queue === 'reported' ? (
              <FilterSelect
                label="Reason"
                value={f.reportReason}
                onChange={(v) => list.setFilter('reportReason', v)}
                options={[
                  { value: 'WRONG_ANSWER', label: 'Wrong answer (check key)' },
                  { value: 'WRONG_EXPLANATION', label: 'Wrong explanation' },
                  { value: 'TYPO', label: 'Typo' },
                  { value: 'OUTDATED', label: 'Outdated' },
                  { value: 'BROKEN_CONTENT', label: 'Broken' },
                  { value: 'OTHER', label: 'Other' },
                ]}
              />
            ) : null}
            <FilterSelect
              label="Status"
              value={f.status}
              onChange={(v) => list.setFilter('status', v)}
              options={['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'RETIRED'].map((s) => ({ value: s, label: s.toLowerCase() }))}
            />
            <FilterSelect
              label="Exam"
              value={f.examId}
              onChange={(v) => list.setFilter('examId', v)}
              options={(exams.data ?? []).map((e) => ({ value: e.id, label: e.name.en }))}
            />
            <FilterSelect
              label="Difficulty"
              value={f.difficulty}
              onChange={(v) => list.setFilter('difficulty', v)}
              options={['EASY', 'MEDIUM', 'HARD'].map((s) => ({ value: s, label: s.toLowerCase() }))}
            />
            <FilterSelect
              label="Language"
              value={f.locale}
              onChange={(v) => list.setFilter('locale', v)}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ml', label: 'Malayalam' },
                { value: 'hi', label: 'Hindi' },
              ]}
            />
          </>
        }
      />
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Publish ${pending?.ids.length ?? 0} ${pending?.ids.length === 1 ? 'question' : 'questions'}?`}
        description="Learners will see them at once."
        actionLabel="Publish"
        destructive={false}
        onConfirm={() => {
          if (!pending) return;
          publish.mutate(pending.ids, { onSuccess: pending.clear });
          setPending(null);
        }}
      />
    </PermissionGate>
  );
}

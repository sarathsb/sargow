import { UploadIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { usePermission } from '@/lib/session';
import { localized } from '@/lib/utils';
import { useContentList, type ContentItem } from '../../api';
import { ContentStatusBadge, WorkflowActions } from '../../components';

/** A chapter's notes, PDFs and videos, with the button to publish each and to upload more. */
export function ChapterFiles({ examId, subjectId, topicId, title, onClose }: { examId: string; subjectId: string; topicId: string; title: string; onClose: () => void }) {
  const canAdd = usePermission('content.create');
  const files = useContentList<ContentItem>('materials', { page: 1, limit: 100, search: '', sort: null, filters: { topicId } });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Files in {title}</DialogTitle>
          <DialogDescription>Learners see a file only once it is Published.</DialogDescription>
        </DialogHeader>
        {files.isError ? (
          <ErrorState error={files.error} onRetry={() => files.refetch()} />
        ) : files.isPending ? (
          <Skeleton className="h-24" />
        ) : !files.data.items.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No files yet. Upload a PDF, video or note for this chapter.</p>
        ) : (
          <ul className="max-h-[50vh] overflow-y-auto rounded-md border">
            {files.data.items.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 border-b px-3 py-2 last:border-b-0">
                <Link to={`/content/materials/${f.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline">
                  {localized(f.title) || 'Untitled'}
                </Link>
                <ContentStatusBadge status={f.status} scheduledAt={f.scheduledAt} />
                <WorkflowActions kind="materials" item={f} />
              </li>
            ))}
          </ul>
        )}
        {canAdd ? (
          <Button asChild className="justify-self-start">
            <Link to={`/content/materials/new?${new URLSearchParams({ examId, subjectId, topicId })}`}>
              <UploadIcon /> Upload a file
            </Link>
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

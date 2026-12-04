import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { exportReport } from './api';

export function ExportButton({ type, label }: { type: 'students' | 'dashboard'; label: string }) {
  const download = useMutation({
    mutationFn: () => exportReport(type),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
      {label}
    </Button>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getQuestion, transitionQuestion } from './api';

type Action = Parameters<typeof transitionQuestion>[1];

/** One question and its lifecycle actions, shared by the preview and review pages. */
export function useQuestion(id: string) {
  const client = useQueryClient();
  const key = ['admin', 'questions', 'one', id];
  const question = useQuery({ queryKey: key, queryFn: () => getQuestion(id) });
  const transition = useMutation({
    mutationFn: (action: Action) => transitionQuestion(id, action),
    onSuccess: (updated) => {
      client.setQueryData(key, updated);
      void client.invalidateQueries({ queryKey: ['admin', 'questions'] });
      toast.success(`Question is now ${updated.status.toLowerCase()}`);
    },
    onError: (error) => toast.error(error.message),
  });
  return { question, transition };
}

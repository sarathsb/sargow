/** Payload builders for the course form's Syllabus select ('' = none chosen). */
export function courseCreatePayload(input: {
  name: string;
  code: string;
  examId: string;
}) {
  const { examId, ...rest } = input;
  return examId ? { ...rest, examId } : rest;
}

/** PATCH body: null clears the syllabus. */
export function syllabusPatch(examId: string): { examId: string | null } {
  return { examId: examId || null };
}

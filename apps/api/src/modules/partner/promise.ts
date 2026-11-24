/** When a learner promises to study: picked from a short list, never typed. */
export const PROMISE_TRIGGERS = [
  'AFTER_SCHOOL',
  'AFTER_TUITION',
  'AFTER_TEA',
  'BEFORE_DINNER',
] as const;
export type PromiseTriggerCode = (typeof PROMISE_TRIGGERS)[number];

/** How long the promise is for, in minutes. */
export const PROMISE_MINUTES = [5, 10, 15, 20, 30] as const;

export function isPromiseMinutes(n: number): boolean {
  return (PROMISE_MINUTES as readonly number[]).includes(n);
}

/** Small per-learner values kept in this browser only. Falls back to memory when storage is blocked. */
const memory = new Map<string, string>();
const prefix = 'sargow.learner.device';

export function readDevice<T>(owner: string, name: string, fallback: T): T {
  const key = `${prefix}.${name}.${owner}`;
  let raw = memory.get(key) ?? null;
  try { raw = localStorage.getItem(key) ?? raw; } catch { /* Storage can be blocked. */ }
  if (raw === null) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

export function writeDevice(owner: string, name: string, value: unknown) {
  const key = `${prefix}.${name}.${owner}`;
  const raw = JSON.stringify(value);
  try {
    localStorage.setItem(key, raw);
    memory.delete(key);
  } catch {
    memory.set(key, raw);
  }
}

import type { ReactNode } from 'react';

export const avatars = [
  ['owl', '🦉'], ['tiger', '🐯'], ['elephant', '🐘'], ['peacock', '🦚'],
  ['dolphin', '🐬'], ['lion', '🦁'], ['panda', '🐼'], ['fox', '🦊'],
  ['turtle', '🐢'], ['bee', '🐝'], ['butterfly', '🦋'], ['penguin', '🐧'],
] as const;

export function Avatar({ id, fallback, size = 'medium' }: {
  id?: string | null; fallback?: ReactNode; size?: 'small' | 'medium' | 'large';
}) {
  const emoji = avatars.find(([key]) => key === id)?.[1];
  return <span className={`avatar avatar-${size}${emoji ? ' avatar-picture' : ''}`} aria-hidden>{emoji || fallback}</span>;
}

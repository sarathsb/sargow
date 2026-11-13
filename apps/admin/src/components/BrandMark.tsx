import { useId } from 'react';

/** Sargow mark: two learners rising from an open book under a star (brand kit). */
export function BrandMark({ size = 36, onDark = false }: { size?: number; onDark?: boolean }) {
  const id = useId().replace(/:/g, '');
  const book = onDark ? '#FFFFFF' : '#071B35';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`p${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B4FD8" />
          <stop offset="1" stopColor="#6A2FB3" />
        </linearGradient>
        <linearGradient id={`b${id}`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#16BDE0" />
          <stop offset="1" stopColor="#1255A5" />
        </linearGradient>
      </defs>
      <path d="M32 2.5 34.3 9.7 41.5 12 34.3 14.3 32 21.5 29.7 14.3 22.5 12 29.7 9.7Z" fill="#16BDE0" />
      <path d="M22 12.5 23 15 25.5 16 23 17 22 19.5 21 17 18.5 16 21 15Z" fill="#1E7FE0" />
      <path d="M42 12.5 43 15 45.5 16 43 17 42 19.5 41 17 38.5 16 41 15Z" fill="#1E7FE0" />
      <circle cx="23" cy="27" r="4.2" fill={`url(#p${id})`} />
      <path d="M9 22c5 7 11 10 16.5 11.5 1.8 5 2.2 9.6 3.2 15C22 44.5 16 38.5 13.5 32 12 28.5 10.5 25.5 9 22Z" fill={`url(#p${id})`} />
      <circle cx="41" cy="27" r="4.2" fill={`url(#b${id})`} />
      <path d="M55 22c-5 7-11 10-16.5 11.5-1.8 5-2.2 9.6-3.2 15C42 44.5 48 38.5 50.5 32 52 28.5 53.5 25.5 55 22Z" fill={`url(#b${id})`} />
      <path d="M7 50.5c9.5-3.6 18-2.6 25 3.5 7-6.1 15.5-7.1 25-3.5" fill="none" stroke={book} strokeWidth="3" strokeLinecap="round" />
      <path d="M12 57c7.2-2.6 14-1.8 20 2.4 6-4.2 12.8-5 20-2.4" fill="none" stroke={`url(#b${id})`} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

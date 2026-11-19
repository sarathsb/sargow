import { IsIn, IsOptional, Matches } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class MetricsRangeQueryDto {
  /** First India day (YYYY-MM-DD), inclusive. */
  @Matches(DAY, { message: 'from must be YYYY-MM-DD' })
  from!: string;

  /** Last India day (YYYY-MM-DD), inclusive. */
  @Matches(DAY, { message: 'to must be YYYY-MM-DD' })
  to!: string;
}

export const SERIES_METRICS = [
  'dau',
  'signups',
  'revenue',
  'paid_subscribers',
  'mrr',
  'quiz_attempts',
  'mock_completions',
  'churned',
] as const;
export type SeriesMetric = (typeof SERIES_METRICS)[number];

export class MetricsSeriesQueryDto extends MetricsRangeQueryDto {
  @IsIn(SERIES_METRICS)
  metric!: SeriesMetric;

  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  interval?: 'day' | 'week' | 'month';
}

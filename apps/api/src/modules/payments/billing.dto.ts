import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsLocalizedText } from '../../common/localized';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

/** Feature flags a plan can switch on; read by the app and entitlements. */
export const PLAN_FEATURES = [
  'premiumQuizzes',
  'premiumMaterials',
  'advancedMocks',
  'analytics',
  'adFree',
] as const;

export const PLAN_INTERVALS = { month: 30, quarter: 90, year: 365 } as const;
export type PlanInterval = keyof typeof PLAN_INTERVALS;

export class SavePlanDto {
  @IsOptional()
  @Matches(/^[a-z0-9_]{2,40}$/, {
    message: 'code must be 2–40 lowercase letters, digits or _',
  })
  code?: string;

  @IsOptional()
  @IsLocalizedText({ max: 80, requireEn: true })
  name?: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 500 })
  description?: Record<string, string> | null;

  /** Price in paise (₹99 = 9900). */
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  priceInPaise?: number;

  @IsOptional()
  @IsIn(Object.keys(PLAN_INTERVALS))
  interval?: PlanInterval;

  /** Days of access per payment; defaults from the interval. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  durationDays?: number;

  /** What the plan unlocks (see PLAN_FEATURES). */
  @IsOptional()
  @IsObject()
  features?: Record<string, boolean>;

  @IsOptional()
  @IsBoolean()
  allowAutopay?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class PaymentListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'])
  status?: string;

  @IsOptional()
  @IsIn(['SUBSCRIPTION', 'LIVE_CLASS', 'INSTITUTE_FEE'])
  purpose?: string;

  /** India day (YYYY-MM-DD). */
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class RefundDto {
  @IsInt()
  @Min(100)
  amountInPaise!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  /** End the learner's premium access now (full refunds usually do). */
  @IsOptional()
  @IsBoolean()
  revokeAccess?: boolean;
}

export class SubscriptionListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['PENDING', 'TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED'])
  status?: string;

  @IsOptional()
  @IsIn(['ONE_TIME', 'AUTOPAY'])
  mode?: string;

  @IsOptional()
  @IsUUID()
  planId?: string;

  /** Only subscriptions whose access ends within this many days. */
  @IsOptional()
  @Matches(/^\d{1,3}$/)
  endingInDays?: string;
}

export class CancelSubscriptionDto {
  /** Keep access until the paid period ends (default) or end it now. */
  @IsOptional()
  @IsBoolean()
  atPeriodEnd?: boolean;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class ExtendSubscriptionDto {
  @IsInt()
  @Min(1)
  @Max(365)
  days!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

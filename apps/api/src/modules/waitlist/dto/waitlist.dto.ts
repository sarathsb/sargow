import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export const WAITLIST_ROLES = [
  'student',
  'parent',
  'teacher',
  'institution',
] as const;
export const WAITLIST_INTERESTS = [
  'school',
  'higher-secondary',
  'college',
  'competitive',
  'skills',
] as const;

/** Indian mobile → +91XXXXXXXXXX; anything else is returned as-is and fails @Matches. */
export function normalizeIndianMobile(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const digits = value.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  const local = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : value;
}

/** Trim, collapse whitespace, drop control characters. */
const cleanText = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        // Matching control characters is the point here.
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .replace(/\s+/g, ' ')
    : value;

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const CAMPAIGN_LABEL = /^[\w.\-+ ]*$/;

/** Where the visitor came from. Only short campaign labels and a host name. */
export class WaitlistAttributionDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(CAMPAIGN_LABEL)
  @Transform(lower)
  utmSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(CAMPAIGN_LABEL)
  @Transform(lower)
  utmMedium?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(CAMPAIGN_LABEL)
  @Transform(lower)
  utmCampaign?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(CAMPAIGN_LABEL)
  @Transform(lower)
  utmContent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(253)
  @Matches(/^[a-z0-9.-]+$/)
  @Transform(lower)
  referrerHost?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^\/[\w\-./]*$/)
  landingPath?: string;
}

/** Body of POST /public/waitlist (the sargow.in early-access form, docs/website.md). */
export class JoinWaitlistDto {
  @Transform(cleanText)
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional()
  @Transform(({ value }) => normalizeIndianMobile(value))
  @IsString()
  @Matches(/^\+91[6-9]\d{9}$/, {
    message: 'phone must be an Indian mobile number',
  })
  phone?: string;

  @IsOptional()
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsIn(WAITLIST_ROLES)
  role!: (typeof WAITLIST_ROLES)[number];

  @IsOptional()
  @IsIn(WAITLIST_INTERESTS)
  interest?: (typeof WAITLIST_INTERESTS)[number];

  @IsIn(['en', 'ml'])
  language!: 'en' | 'ml';

  // Read the raw value: implicit conversion would turn any non-empty string into true.
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.consent)
  @Equals(true, { message: 'consent must be given' })
  consent!: true;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  consentVersion!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => WaitlistAttributionDto)
  attribution?: WaitlistAttributionDto;
}

export class ListWaitlistQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(WAITLIST_ROLES)
  role?: string;

  @IsOptional()
  @IsIn(WAITLIST_INTERESTS)
  interest?: string;

  /** utm_source label, or "direct" for sign-ups without one. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  source?: string;

  @IsOptional()
  @IsIn(['yes', 'no'])
  contacted?: 'yes' | 'no';
}

export class UpdateWaitlistSignupDto {
  @IsBoolean()
  contacted!: boolean;
}

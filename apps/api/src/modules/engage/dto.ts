import { EducationLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CONTENT_LOCALES, IsLocalizedText } from '../../common/localized';

export const CHANNELS = ['PUSH', 'IN_APP', 'EMAIL'] as const;
export type Channel = (typeof CHANNELS)[number];
export const AD_FORMATS = [
  'BANNER',
  'NATIVE',
  'INTERSTITIAL',
  'REWARDED',
] as const;
const httpUrl = { protocols: ['http', 'https'], require_protocol: true };

export class SegmentRulesDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsEnum(EducationLevel, { each: true })
  levels?: EducationLevel[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  examIds?: string[];

  @IsOptional()
  @IsIn(['FREE', 'PREMIUM'])
  plan?: 'FREE' | 'PREMIUM';

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  language?: 'en' | 'ml' | 'hi';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  activeWithinDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  inactiveForDays?: number;

  @IsOptional()
  @IsIn(['MINOR', 'ADULT'])
  ageGroup?: 'MINOR' | 'ADULT';
}

export class SegmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ValidateNested()
  @Type(() => SegmentRulesDto)
  rules!: SegmentRulesDto;
}

export class SegmentPreviewDto {
  @ValidateNested()
  @Type(() => SegmentRulesDto)
  rules!: SegmentRulesDto;
}

export class TemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsLocalizedText({ max: 120, requireEn: true })
  title!: Record<string, string>;

  @IsLocalizedText({ max: 2000, requireEn: true })
  body!: Record<string, string>;

  @IsOptional()
  @IsUrl(httpUrl)
  linkUrl?: string | null;
}

export class CampaignListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'FAILED', 'CANCELLED'])
  status?: string;
}

export class CampaignDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsIn(CHANNELS, { each: true })
  channels!: Channel[];

  /** No segment means every reachable learner. */
  @IsOptional()
  @IsUUID()
  segmentId?: string | null;

  @IsOptional()
  @IsUUID()
  templateId?: string | null;

  @IsLocalizedText({ max: 120, requireEn: true })
  title!: Record<string, string>;

  @IsLocalizedText({ max: 2000, requireEn: true })
  body!: Record<string, string>;

  @IsOptional()
  @IsUrl(httpUrl)
  linkUrl?: string | null;
}

export class ScheduleDto {
  /** Omit to send now. */
  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;
}

export class CampaignEventDto {
  @IsIn(['opened', 'clicked'])
  type!: 'opened' | 'clicked';
}

export class AdPlacementDto {
  @IsString()
  @Matches(/^[a-z0-9_]{2,40}$/, {
    message: 'key: lowercase letters, digits and _',
  })
  key!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  screen!: string;

  @IsIn(AD_FORMATS)
  format!: (typeof AD_FORMATS)[number];

  @IsString()
  @Matches(/^ca-app-pub-\d+\/\d+$/, {
    message: 'androidUnitId must look like ca-app-pub-123/456',
  })
  androidUnitId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^ca-app-pub-\d+\/\d+$/, {
    message: 'iosUnitId must look like ca-app-pub-123/456',
  })
  iosUnitId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  dailyCap?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86400)
  minIntervalSec?: number | null;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;
}

export class AffiliateUpdateDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsUrl(httpUrl)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  partner?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionPct?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DateRangeDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class BirthYearDto {
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  birthYear!: number;
}

export class BannerDto {
  @IsLocalizedText({ max: 120, requireEn: true })
  title!: Record<string, string>;

  @IsUrl(httpUrl)
  imageUrl!: string;

  /** A web link, or an app route such as /premium. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/|\/)/, {
    message: 'linkUrl must be a web link or an app path starting with /',
  })
  linkUrl?: string | null;

  @IsOptional()
  @IsUUID()
  examId?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @IsOptional()
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @IsISO8601()
  endsAt?: string | null;
}

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  EducationLevel,
  LiveBookingStatus,
  LiveSessionKind,
  RefundStatus,
  ReviewStatus,
  TeacherStatus,
} from '@prisma/client';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

const CLOCK = /^([01]\d|2[0-4]):[0-5]\d$/;

// ─── Teacher profile ────────────────────────────────────────────────────────

export class QualificationDto {
  @IsString()
  @Length(2, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  institution?: string;

  @IsOptional()
  @IsInt()
  @Min(1950)
  @Max(2100)
  year?: number;
}

export class UpsertTeacherProfileDto {
  @IsString()
  @Length(5, 120)
  headline!: string;

  @IsString()
  @Length(20, 2000)
  bio!: string;

  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QualificationDto)
  qualifications!: QualificationDto[];

  @IsInt()
  @Min(0)
  @Max(60)
  experienceYears!: number;

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @Length(2, 60, { each: true })
  subjects!: string[];

  @IsArray()
  @ArrayMaxSize(10)
  @IsEnum(EducationLevel, { each: true })
  levels!: EducationLevel[];

  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @Length(2, 30, { each: true })
  languages!: string[];
}

export class AvailabilityRuleDto {
  @IsInt()
  @Min(0)
  @Max(6)
  weekday!: number;

  @Matches(CLOCK, { message: 'start must be HH:MM' })
  start!: string;

  @Matches(CLOCK, { message: 'end must be HH:MM' })
  end!: string;
}

export class SetAvailabilityDto {
  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityRuleDto)
  rules!: AvailabilityRuleDto[];

  @IsInt()
  @Min(0)
  @Max(60)
  bufferMinutes!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  maxSessionsPerDay!: number;
}

export class AddTimeOffDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  reason?: string;
}

export class CreateOfferingDto {
  @IsString()
  @Length(3, 80)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  subject?: string;

  @IsIn([30, 45, 60, 90])
  durationMinutes!: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  priceInPaise!: number;

  @IsOptional()
  @IsBoolean()
  isTrial?: boolean;
}

export class UpdateOfferingDto {
  @IsOptional()
  @IsString()
  @Length(3, 80)
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  priceInPaise?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReplyReviewDto {
  @IsString()
  @Length(2, 600)
  reply!: string;
}

// ─── Sessions and bookings ──────────────────────────────────────────────────

export class ScheduleClassDto {
  @IsIn([LiveSessionKind.GROUP, LiveSessionKind.WEBINAR])
  kind!: LiveSessionKind;

  @IsString()
  @Length(5, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  subject?: string;

  @IsDateString()
  startsAt!: string;

  @IsInt()
  @Min(30)
  @Max(180)
  durationMinutes!: number;

  @IsInt()
  @Min(2)
  @Max(500)
  capacity!: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  priceInPaise!: number;
}

export class AdminScheduleClassDto extends ScheduleClassDto {
  @IsUUID()
  teacherId!: string;
}

export class CancelDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class BookSlotDto {
  @IsUUID()
  offeringId!: string;

  @IsDateString()
  startsAt!: string;
}

export class ReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

// ─── Queries ────────────────────────────────────────────────────────────────

export class TeacherSearchDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  language?: string;

  @IsOptional()
  @IsEnum(EducationLevel)
  level?: EducationLevel;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPriceInPaise?: number;
}

export class SlotsQueryDto {
  @IsUUID()
  offeringId!: string;
}

export class ScopeQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['upcoming', 'past'])
  scope?: 'upcoming' | 'past';
}

export class LiveClassQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn([LiveSessionKind.GROUP, LiveSessionKind.WEBINAR])
  kind?: LiveSessionKind;
}

export class AdminTeacherQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(TeacherStatus)
  status?: TeacherStatus;
}

export class TeacherDecisionDto {
  @IsIn([
    TeacherStatus.VERIFIED,
    TeacherStatus.REJECTED,
    TeacherStatus.SUSPENDED,
  ])
  status!: TeacherStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class AdminSessionQueryDto extends ScopeQueryDto {
  @IsOptional()
  @IsEnum(LiveSessionKind)
  kind?: LiveSessionKind;
}

export class AdminBookingQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(LiveBookingStatus)
  status?: LiveBookingStatus;

  @IsOptional()
  @IsEnum(RefundStatus)
  refundStatus?: RefundStatus;
}

export class RefundProcessedDto {
  @IsString()
  @Length(3, 80)
  reference!: string;
}

export class AdminReviewQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;
}

export class ModerateReviewDto {
  @IsEnum(ReviewStatus)
  status!: ReviewStatus;
}

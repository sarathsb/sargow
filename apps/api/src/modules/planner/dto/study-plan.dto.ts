import { StudyPlanBreakKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_DAILY_HOURS } from '../plan-generator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MSG = 'must be a date like 2027-03-09';

export class StudyPlanSubjectDto {
  @IsUUID()
  subjectId!: string;

  /** 1 = need a lot of help, 5 = confident. */
  @IsInt()
  @Min(1)
  @Max(5)
  confidence!: number;

  @IsOptional()
  @Matches(DAY, { message: `examDate ${DAY_MSG}` })
  examDate?: string;
}

export class StudyPlanBreakDto {
  @IsEnum(StudyPlanBreakKind)
  kind!: StudyPlanBreakKind;

  @Matches(DAY, { message: `fromDate ${DAY_MSG}` })
  fromDate!: string;

  @Matches(DAY, { message: `toDate ${DAY_MSG}` })
  toDate!: string;
}

export class CreateStudyPlanDto {
  @IsUUID()
  examId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StudyPlanSubjectDto)
  subjects!: StudyPlanSubjectDto[];

  @IsNumber()
  @Min(0.5)
  @Max(MAX_DAILY_HOURS)
  weekdayHours!: number;

  @IsNumber()
  @Min(0.5)
  @Max(MAX_DAILY_HOURS)
  holidayHours!: number;

  @IsOptional()
  @IsBoolean()
  saturdayHoliday?: boolean;

  /** Weekly day with no study, 0 = Sunday. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  restDay?: number | null;

  /** Defaults to today (IST). */
  @IsOptional()
  @Matches(DAY, { message: `startsOn ${DAY_MSG}` })
  startsOn?: string;

  /** Defaults to the last subject exam date. Needed when no subject has an exam date. */
  @IsOptional()
  @Matches(DAY, { message: `endsOn ${DAY_MSG}` })
  endsOn?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StudyPlanBreakDto)
  breaks?: StudyPlanBreakDto[];
}

/** Every field optional. Arrays replace the stored list. Future unfinished items are regenerated. */
export class UpdateStudyPlanDto {
  /** True pauses the plan (its unfinished tasks are removed); false resumes and plans from today. */
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  /** 0 = Sunday; null removes the rest day. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  restDay?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StudyPlanSubjectDto)
  subjects?: StudyPlanSubjectDto[];

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(MAX_DAILY_HOURS)
  weekdayHours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(MAX_DAILY_HOURS)
  holidayHours?: number;

  @IsOptional()
  @IsBoolean()
  saturdayHoliday?: boolean;

  @IsOptional()
  @Matches(DAY, { message: `endsOn ${DAY_MSG}` })
  endsOn?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StudyPlanBreakDto)
  breaks?: StudyPlanBreakDto[];
}

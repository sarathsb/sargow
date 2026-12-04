import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { IsLocalizedText } from '../../common/localized';

export const ASSESSMENT_KINDS = ['quizzes', 'mocks'] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];
export const QUIZ_TYPES = [
  'TOPIC',
  'SUBJECT',
  'FULL',
  'PYQ',
  'DAILY',
  'CURRENT_AFFAIRS',
] as const;
export const PAPER_TYPES = ['PREVIOUS', 'MODEL'] as const;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class SaveAssessmentDto {
  @IsOptional()
  @IsLocalizedText({ max: 300, requireEn: true })
  title?: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 2000 })
  description?: Record<string, string> | null;

  @IsOptional()
  @Matches(SLUG, { message: 'slug must be lowercase words joined by dashes' })
  @MaxLength(120)
  slug?: string;

  @IsOptional()
  @IsUUID()
  examId?: string | null;

  /** Quizzes only. */
  @IsOptional()
  @IsUUID()
  subjectId?: string | null;

  /** Quizzes only. */
  @IsOptional()
  @IsUUID()
  topicId?: string | null;

  /** Quizzes only. */
  @IsOptional()
  @IsIn(QUIZ_TYPES)
  quizType?: string;

  @IsOptional()
  @IsBoolean()
  isDaily?: boolean;

  @IsOptional()
  @IsISO8601()
  dailyDate?: string | null;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;

  /** Mock tests only: listed under Exam papers in the app. */
  @IsOptional()
  @IsIn(PAPER_TYPES)
  paperType?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1990)
  @Max(2100)
  paperYear?: number | null;

  /** Whole-test timer in seconds (mock tests need one). */
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(6 * 3600)
  durationSec?: number | null;

  /** Marks taken off per wrong answer (e.g. 0.33). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  negativeMark?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxAttempts?: number | null;

  @IsOptional()
  @IsISO8601()
  opensAt?: string | null;

  @IsOptional()
  @IsISO8601()
  closesAt?: string | null;

  /** Last rule set used to pick questions, kept so it can be re-run. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  buildRules?: Record<string, unknown>[];
}

export class ItemDto {
  @IsUUID()
  questionId!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  marks!: number;
}

export class SectionDto {
  @IsLocalizedText({ max: 200, requireEn: true })
  title!: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(6 * 3600)
  durationSec?: number | null;

  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  questions!: ItemDto[];
}

/** Replaces all sections and questions of an assessment. */
export class SaveItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SectionDto)
  sections!: SectionDto[];
}

export class RuleDto {
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  /** One past paper, in its own question order. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  paperCode?: string;

  @IsInt()
  @Min(1)
  @Max(100)
  count!: number;
}

export class GenerateDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RuleDto)
  rules!: RuleDto[];

  /** Question ids already chosen, so they aren't picked again. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  excludeIds?: string[];
}

export class QuestionPickerQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
}

export class LeaderboardQueryDto {
  @IsIn(['daily', 'weekly', 'monthly', 'all_time'])
  period!: 'daily' | 'weekly' | 'monthly' | 'all_time';

  @IsOptional()
  @IsString()
  @MaxLength(20)
  periodKey?: string;

  @IsOptional()
  @IsUUID()
  examId?: string;
}

export class LeaderboardUserDto {
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  /** Replace an offensive display name. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  displayName?: string;
}

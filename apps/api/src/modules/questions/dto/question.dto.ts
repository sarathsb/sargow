import { CONTENT_LOCALES } from '../../../common/localized';
import { ReportReason } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

const QUESTION_TYPES = [
  'MCQ',
  'MULTIPLE_CORRECT',
  'TRUE_FALSE',
  'MATCH',
  'ASSERTION_REASON',
  'NUMERIC',
  'FILL_BLANK',
  'SHORT_ANSWER',
  'LONG_ANSWER',
];

export class LocalizedTextDto {
  @IsString()
  @MaxLength(5000)
  en!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  ml?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  hi?: string;
}

export class QuestionOptionDto {
  @IsString()
  @MaxLength(8)
  key!: string;

  @IsObject()
  text!: LocalizedTextDto;

  @IsBoolean()
  isCorrect!: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

/** Past-paper source fields, shared by create and update. */
export class ProvenanceDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  paperCode?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  paperQuestionNo?: number | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString()
  examDate?: string | null;

  @IsOptional()
  @IsIn(['PROVISIONAL', 'FINAL'])
  keyStatus?: string | null;

  @IsOptional()
  @Matches(/^https:\/\/\S+$/)
  paperUrl?: string | null;

  @IsOptional()
  @Matches(/^https:\/\/\S+$/)
  keyUrl?: string | null;
}

export class CreateQuestionDto extends ProvenanceDto {
  @IsUUID()
  examId!: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsIn(QUESTION_TYPES)
  type?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;

  @IsObject()
  stem!: LocalizedTextDto;

  @IsOptional()
  @IsObject()
  explanation?: LocalizedTextDto;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;

  /** Two or more for option types; empty for typed and written types. */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options!: QuestionOptionDto[];

  /** Key for NUMERIC / FILL_BLANK, model answer for written types; never in quizzes. */
  @IsOptional()
  @IsObject()
  answerSpec?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateQuestionDto extends ProvenanceDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string | null;

  @IsOptional()
  @IsUUID()
  topicId?: string | null;

  @IsOptional()
  @IsIn(QUESTION_TYPES)
  type?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;

  @IsOptional()
  @IsObject()
  stem?: LocalizedTextDto;

  @IsOptional()
  @IsObject()
  explanation?: LocalizedTextDto | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string | null;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsObject()
  answerSpec?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class QuestionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: string;

  @IsOptional()
  @IsIn(['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'RETIRED'])
  status?: string;

  @IsOptional()
  @IsIn(QUESTION_TYPES)
  type?: string;

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  locale?: string;

  /** Only questions with open reports, most reported first. */
  @IsOptional()
  @IsIn(['true', 'false'])
  reported?: string;

  /** With reported=true: only this kind of report, e.g. WRONG_ANSWER for answer-key checks. */
  @IsOptional()
  @IsEnum(ReportReason)
  reportReason?: ReportReason;
}

/** Rows parsed from a CSV in the admin. Keys are the CSV headers; see questions.import.ts. */
export class ImportQuestionsDto {
  @IsUUID()
  examId!: string;

  /** Defaults to true: check only, save nothing. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  /** Defaults to true: rows that exactly match a bank question or an earlier row are not saved. */
  @IsOptional()
  @IsBoolean()
  skipDuplicates?: boolean;

  @IsArray()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @Type(() => Object)
  rows!: Record<string, string>[];
}

export class BulkPublishQuestionsDto {
  /** At most one page of the question list. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

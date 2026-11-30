import { CONTENT_LOCALES } from '../../../common/localized';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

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

export class CreateQuestionDto {
  @IsUUID()
  examId!: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsIn(['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE', 'MATCH', 'ASSERTION_REASON'])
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

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options!: QuestionOptionDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateQuestionDto {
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
  @IsIn(['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE', 'MATCH', 'ASSERTION_REASON'])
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
  @IsIn(['MCQ', 'MULTIPLE_CORRECT', 'TRUE_FALSE', 'MATCH', 'ASSERTION_REASON'])
  type?: string;

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  locale?: string;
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

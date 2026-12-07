import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const CONTENT_TYPES = [
  'PDF',
  'DOCUMENT',
  'IMAGE',
  'VIDEO_URL',
  'EXTERNAL_LINK',
  'TEXT',
] as const;

const TARGET_SCOPES = [
  'ORGANIZATION',
  'BRANCH',
  'COURSE',
  'BATCH',
  'STUDENT',
] as const;

export class LearningTargetDto {
  @IsIn(TARGET_SCOPES)
  scope!: (typeof TARGET_SCOPES)[number];

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsOptional()
  @IsUUID()
  studentProfileId?: string;
}

export class CreateLearningMaterialDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;

  @IsIn(CONTENT_TYPES)
  contentType!: (typeof CONTENT_TYPES)[number];

  @IsOptional()
  @IsString()
  bodyText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  externalUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  thumbnailUrl?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LearningTargetDto)
  targets!: LearningTargetDto[];
}

export class UpdateLearningMaterialDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;

  @IsOptional()
  @IsString()
  bodyText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  externalUrl?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LearningTargetDto)
  targets?: LearningTargetDto[];

  @IsOptional()
  @IsIn(['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED'])
  status?: string;
}

export class CreateAssignmentDto {
  @IsUUID()
  batchId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  instructions?: string;

  @IsDateString()
  dueAt!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxMarks?: number;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;

  /** A published SHORT_ANSWER / LONG_ANSWER question to answer and mark. */
  @IsOptional()
  @IsUUID()
  questionId?: string;
}

export class UpdateAssignmentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  instructions?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxMarks?: number;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string | null;

  /** null removes the question. */
  @IsOptional()
  @IsUUID()
  questionId?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'CLOSED'])
  status?: string;
}

export class SubmitAssignmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  textAnswer?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;
}

export class GradeSubmissionDto {
  /** Worked out from pointsHit when left out. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  marksAwarded?: number;

  /** Ticked marking points of the written question (indexes). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(9, { each: true })
  pointsHit?: number[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  remarks?: string;

  @IsOptional()
  @IsIn(['GRADED', 'RETURNED'])
  status?: 'GRADED' | 'RETURNED';
}

export class LmsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  batchId?: string;
}

export class WrittenQuestionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  topicId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

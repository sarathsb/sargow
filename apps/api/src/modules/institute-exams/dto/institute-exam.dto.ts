import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AssessmentQuestionDto {
  @IsUUID()
  questionId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  marks?: number;
}

export class CreateScheduledAssessmentDto {
  @IsUUID()
  batchId!: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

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
  startsAt!: string;

  @IsDateString()
  endsAt!: string;

  @IsInt()
  @Min(60)
  @Max(86400)
  durationSec!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  negativeMark?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AssessmentQuestionDto)
  questions!: AssessmentQuestionDto[];
}

export class UpdateScheduledAssessmentDto {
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
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(86400)
  durationSec?: number;

  @IsOptional()
  @IsIn(['DRAFT', 'SCHEDULED', 'LIVE', 'COMPLETED', 'ARCHIVED'])
  status?: string;
}

export class SubmitAssessmentDto {
  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssessmentAnswerDto)
  answers!: AssessmentAnswerDto[];
}

export class AssessmentAnswerDto {
  @IsUUID()
  questionId!: string;

  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];

  @IsOptional()
  @IsBoolean()
  markedForReview?: boolean;
}

export class CreateQuickQuizDto {
  @IsUUID()
  batchId!: string;

  @IsUUID()
  topicId!: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(20)
  questionCount?: number;

  @IsDateString()
  dueAt!: string;
}

export class AssessmentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

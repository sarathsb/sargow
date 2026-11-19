import { IsLocalizedText } from '../../../common/localized';
import { ContentStatus, EducationLevel } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateExamDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsLocalizedText({ max: 200, requireEn: true })
  name!: Record<string, string>;

  @IsOptional()
  @IsEnum(EducationLevel)
  level?: EducationLevel;

  @IsOptional()
  @IsObject()
  description?: Record<string, string>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class UpdateExamDto {
  @IsOptional()
  @IsLocalizedText({ max: 200, requireEn: true })
  name?: Record<string, string>;

  @IsOptional()
  @IsEnum(EducationLevel)
  level?: EducationLevel;

  @IsOptional()
  @IsObject()
  description?: Record<string, string> | null;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class CreateSubjectDto {
  @IsUUID()
  examId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  slug!: string;

  @IsLocalizedText({ max: 200, requireEn: true })
  name!: Record<string, string>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class UpdateSubjectDto {
  @IsOptional()
  @IsLocalizedText({ max: 200, requireEn: true })
  name?: Record<string, string>;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class CreateTopicDto {
  @IsUUID()
  subjectId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  slug!: string;

  @IsLocalizedText({ max: 200, requireEn: true })
  name!: Record<string, string>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

export class UpdateTopicDto {
  @IsOptional()
  @IsLocalizedText({ max: 200, requireEn: true })
  name?: Record<string, string>;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

import {
  ContentStatus,
  MaterialKind,
  QuestionDifficulty,
} from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PAPER_TYPES } from '../../assessments/dto';

export class CreateStudyMaterialDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  slug!: string;

  @IsObject()
  title!: Record<string, string>;

  @IsOptional()
  @IsObject()
  description?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  materialType?: string;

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
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;

  @IsOptional()
  @IsObject()
  body?: Record<string, string>;

  @IsOptional()
  @IsUUID()
  mediaId?: string;

  @IsOptional()
  @IsEnum(MaterialKind)
  kind?: MaterialKind;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(36000)
  durationSec?: number;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  interactiveUrl?: string;

  @IsOptional()
  @IsObject()
  conceptMap?: Record<string, unknown>;

  /** Question papers only. */
  @IsOptional()
  @IsIn(PAPER_TYPES)
  paperType?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1990)
  @Max(2100)
  paperYear?: number | null;
}

export class UpdateStudyMaterialDto {
  @IsOptional()
  @IsObject()
  title?: Record<string, string>;

  @IsOptional()
  @IsObject()
  description?: Record<string, string> | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  materialType?: string;

  @IsOptional()
  @IsUUID()
  examId?: string | null;

  @IsOptional()
  @IsUUID()
  subjectId?: string | null;

  @IsOptional()
  @IsUUID()
  topicId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty | null;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @IsEnum(MaterialKind)
  kind?: MaterialKind;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(36000)
  durationSec?: number;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  interactiveUrl?: string;

  @IsOptional()
  @IsObject()
  conceptMap?: Record<string, unknown>;

  /** Question papers only. */
  @IsOptional()
  @IsIn(PAPER_TYPES)
  paperType?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1990)
  @Max(2100)
  paperYear?: number | null;

  /** Replacing the file or note text creates a new version. */
  @IsOptional()
  @IsUUID()
  mediaId?: string;

  @IsOptional()
  @IsObject()
  body?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  changeNote?: string;
}

import { ContentStatus } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CONTENT_LOCALES } from '../../common/localized';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { WORKFLOW_ACTIONS, type WorkflowAction } from './content-workflow';

export class ContentListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  locale?: string;

  @IsOptional()
  @IsUUID()
  examId?: string;

  /** Materials of one chapter. */
  @IsOptional()
  @IsUUID()
  topicId?: string;

  /** Material kind (NOTE, PDF, …) or feed kind (NEWS, CURRENT_AFFAIRS, GK). */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  type?: string;

  /** Only items with a publish time set. */
  @IsOptional()
  @IsIn(['true'])
  scheduled?: 'true';
}

export class TransitionDto {
  @IsIn(WORKFLOW_ACTIONS)
  action!: WorkflowAction;

  /** Required when rejecting: why it goes back to draft. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** For `schedule`: when to publish (must be in the future). */
  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;
}

export class MediaListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['PDF', 'IMAGE', 'VIDEO', 'AUDIO', 'OTHER'])
  type?: 'PDF' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'OTHER';
}

export class TaxonomyOrderDto {
  @IsIn(['exams', 'subjects', 'topics'])
  level!: 'exams' | 'subjects' | 'topics';

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids!: string[];
}

/** The quizzes on screen, in the order they should now appear. */
export class QuizOrderDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class TranslateDto {
  @IsString()
  @MaxLength(60000)
  text!: string;

  @IsIn(['ml', 'hi'])
  to!: 'ml' | 'hi';
}

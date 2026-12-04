import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { IsLocalizedText } from '../../common/localized';

export class SaveCourseDto {
  @IsOptional()
  @IsLocalizedText({ max: 300, requireEn: true })
  title?: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 5000 })
  description?: Record<string, string> | null;

  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be lowercase words joined by dashes',
  })
  @MaxLength(120)
  slug?: string;

  @IsOptional()
  @IsUUID()
  examId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  level?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  coverUrl?: string | null;

  /** Price to buy on its own, in paise; null = only through a plan. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  priceInPaise?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  includedInPlanIds?: string[];
}

export class LessonDto {
  @IsLocalizedText({ max: 200, requireEn: true })
  title!: Record<string, string>;

  @IsIn(['MATERIAL', 'QUIZ', 'MOCK_TEST', 'LIVE_SESSION', 'VIDEO'])
  kind!: 'MATERIAL' | 'QUIZ' | 'MOCK_TEST' | 'LIVE_SESSION' | 'VIDEO';

  @IsOptional()
  @IsUUID()
  refId?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  videoUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMin?: number;

  /** Free to watch before buying. */
  @IsOptional()
  @IsBoolean()
  isPreview?: boolean;
}

export class ModuleDto {
  @IsLocalizedText({ max: 200, requireEn: true })
  title!: Record<string, string>;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LessonDto)
  lessons!: LessonDto[];
}

export class OutlineDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ModuleDto)
  modules!: ModuleDto[];
}

export class CohortDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsISO8601()
  startsAt!: string;

  @IsISO8601()
  endsAt!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  capacity?: number | null;
}

export class EnrollDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsUUID()
  cohortId?: string;
}

export class EnrollmentQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  cohortId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'CANCELLED'])
  status?: 'ACTIVE' | 'CANCELLED';
}

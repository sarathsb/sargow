import { IsLocalizedText } from '../../../common/localized';
import { ContentStatus, FeedKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class FeedQueryDto {
  @IsOptional()
  @IsEnum(FeedKind)
  kind?: FeedKind;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class AdminFeedQueryDto extends FeedQueryDto {
  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

export class CreateFeedItemDto {
  @IsEnum(FeedKind)
  kind!: FeedKind;

  @IsString()
  @MaxLength(40)
  category!: string;

  @IsLocalizedText({ max: 300, requireEn: true })
  title!: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 2000 })
  summary?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceName?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  sourceUrl?: string;

  @IsOptional()
  @IsBoolean()
  isHighlight?: boolean;
}

export class UpdateFeedItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string;

  @IsOptional()
  @IsLocalizedText({ max: 300, requireEn: true })
  title?: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 2000 })
  summary?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceName?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  sourceUrl?: string;

  @IsOptional()
  @IsBoolean()
  isHighlight?: boolean;
}

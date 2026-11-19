import { CONTENT_LOCALES, IsLocalizedText } from '../../../common/localized';
import { ContentStatus } from '@prisma/client';
import {
  IsIn,
  IsUrl,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBlogDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  slug!: string;

  @IsLocalizedText({ max: 300, requireEn: true })
  title!: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 2000 })
  excerpt?: Record<string, string>;

  @IsLocalizedText({ max: 200000 })
  body!: Record<string, string>;

  @IsOptional()
  @IsString()
  featuredImage?: string;

  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  locale?: string;

  @IsOptional()
  @IsString()
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  canonicalUrl?: string;
}

export class UpdateBlogDto {
  @IsOptional()
  @IsLocalizedText({ max: 300, requireEn: true })
  title?: Record<string, string>;

  @IsOptional()
  @IsLocalizedText({ max: 2000 })
  excerpt?: Record<string, string> | null;

  @IsOptional()
  @IsLocalizedText({ max: 200000 })
  body?: Record<string, string>;

  @IsOptional()
  @IsString()
  featuredImage?: string | null;

  @IsOptional()
  @IsUUID()
  examId?: string | null;

  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  locale?: string;

  @IsOptional()
  @IsString()
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  seoDescription?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  canonicalUrl?: string | null;
}

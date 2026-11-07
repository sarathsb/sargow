import { ContentStatus } from '@prisma/client';
import {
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

  @IsObject()
  title!: Record<string, string>;

  @IsOptional()
  @IsObject()
  excerpt?: Record<string, string>;

  @IsObject()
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
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsString()
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;
}

export class UpdateBlogDto {
  @IsOptional()
  @IsObject()
  title?: Record<string, string>;

  @IsOptional()
  @IsObject()
  excerpt?: Record<string, string> | null;

  @IsOptional()
  @IsObject()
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
  @IsString()
  @MaxLength(8)
  locale?: string;

  @IsOptional()
  @IsString()
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  seoDescription?: string | null;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

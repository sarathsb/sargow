import { PlannerItemStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class PlannerListQueryDto {
  @IsOptional()
  @IsEnum(PlannerItemStatus)
  status?: PlannerItemStatus;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class CreatePlannerItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  relatedType?: string;

  @IsOptional()
  @IsUUID()
  relatedId?: string;
}

export class UpdatePlannerItemDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string | null;

  @IsOptional()
  @IsEnum(PlannerItemStatus)
  status?: PlannerItemStatus;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  relatedType?: string | null;

  @IsOptional()
  @IsUUID()
  relatedId?: string | null;
}

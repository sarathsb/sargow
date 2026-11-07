import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateTimetableSlotDto {
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsString()
  @MinLength(4)
  @MaxLength(8)
  startTime!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(8)
  endTime!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  teacherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  room?: string;
}

export class UpdateTimetableSlotDto {
  @IsOptional()
  @IsUUID()
  batchId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(8)
  startTime?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(8)
  endTime?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subject?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  teacherName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  room?: string | null;
}

export class TimetableQueryDto {
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;
}

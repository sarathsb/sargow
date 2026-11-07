import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MARKS = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

export class CreateAttendanceSessionDto {
  @IsUUID()
  batchId!: string;

  @IsDateString()
  sessionDate!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title?: string;
}

export class AttendanceMarkDto {
  @IsUUID()
  studentProfileId!: string;

  @IsIn(MARKS)
  mark!: (typeof MARKS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class UpsertAttendanceRecordsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceMarkDto)
  records!: AttendanceMarkDto[];
}

export class AttendanceQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  month?: string;
}

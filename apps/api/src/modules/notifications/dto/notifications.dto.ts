import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDeviceTokenDto {
  @IsString()
  @MinLength(8)
  @MaxLength(512)
  token!: string;

  @IsString()
  @IsIn(['android', 'ios', 'web'])
  platform!: string;
}

export class CreateAnnouncementDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(8000)
  body!: string;

  @IsIn(['ALL_MEMBERS', 'BATCH', 'COURSE', 'ROLE'])
  audience!: 'ALL_MEMBERS' | 'BATCH' | 'COURSE' | 'ROLE';

  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsOptional()
  @IsIn(['OWNER', 'ADMIN', 'TEACHER', 'STAFF', 'STUDENT', 'PARENT'])
  roleTarget?: string;

  @IsOptional()
  @IsDateString()
  publishAt?: string;

  @IsOptional()
  @IsBoolean()
  publishNow?: boolean;
}

export class NotificationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['unread', 'all'])
  filter?: 'unread' | 'all';
}

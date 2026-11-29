import { RoleCode } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export const USER_STATUSES = ['active', 'suspended', 'banned', 'inactive'] as const;
export type UserStatusFilter = (typeof USER_STATUSES)[number];
export const USER_ACTIONS = ['activate', 'suspend', 'ban'] as const;
export type UserAction = (typeof USER_ACTIONS)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class ListAdminUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatusFilter;

  @IsOptional()
  @Matches(/^(free|paid|[0-9a-f-]{36})$/i, { message: 'plan must be free, paid or a plan id' })
  plan?: string;

  @IsOptional()
  @IsUUID()
  examCategoryId?: string;

  @IsOptional()
  @IsIn(['en', 'ml', 'hi'])
  locale?: string;

  @IsOptional()
  @IsIn(['learner', 'staff'])
  kind?: 'learner' | 'staff';

  @IsOptional()
  @Matches(DAY, { message: 'joinedFrom must be YYYY-MM-DD' })
  joinedFrom?: string;

  @IsOptional()
  @Matches(DAY, { message: 'joinedTo must be YYYY-MM-DD' })
  joinedTo?: string;
}

export class PatchAdminUserStatusDto {
  /** Preferred: one action with a reason. */
  @IsOptional()
  @IsIn(USER_ACTIONS)
  action?: UserAction;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  /** Legacy fields kept for the old users page. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isSuspended?: boolean;
}

export class BulkAdminUsersDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  ids!: string[];

  @IsIn(USER_ACTIONS)
  action!: UserAction;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateUserNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}

export class UserAttemptsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['QUIZ', 'MOCK_TEST', 'PRACTICE'])
  type?: 'QUIZ' | 'MOCK_TEST' | 'PRACTICE';
}

export class PutAdminUserRolesDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(RoleCode, { each: true })
  roleCodes!: RoleCode[];
}

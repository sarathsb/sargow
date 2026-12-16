import { GroupTab } from '@prisma/client';
import {
  ArrayNotEmpty,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsLocalizedText } from '../../common/localized';

export const GROUP_COLORS = [
  'blue',
  'teal',
  'orange',
  'navy',
  'purple',
] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];

export class CreateGroupDto {
  @IsLocalizedText({ max: 80, requireEn: true })
  name!: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  caption?: string;

  @IsIn(GROUP_COLORS)
  color!: GroupColor;

  @IsEnum(GroupTab)
  tab!: GroupTab;
}

export class UpdateGroupDto {
  @IsOptional()
  @IsLocalizedText({ max: 80, requireEn: true })
  name?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  caption?: string;

  @IsOptional()
  @IsIn(GROUP_COLORS)
  color?: GroupColor;

  @IsOptional()
  @IsEnum(GroupTab)
  tab?: GroupTab;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderGroupsDto {
  @ArrayNotEmpty()
  @IsString({ each: true })
  codes!: string[];
}

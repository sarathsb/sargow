import {
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const TABLE_KEY = /^[a-z0-9][a-z0-9-]{0,59}$/;

export class SavedViewsQueryDto {
  @Matches(TABLE_KEY, {
    message: 'tableKey must be lowercase letters, digits and dashes',
  })
  tableKey!: string;
}

export class CreateSavedViewDto {
  @Matches(TABLE_KEY, {
    message: 'tableKey must be lowercase letters, digits and dashes',
  })
  tableKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  /** The table's URL query (filters, sort, page size) and hidden columns. */
  @IsObject()
  state!: Record<string, unknown>;
}

export class UpdateSavedViewDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsObject()
  state?: Record<string, unknown>;
}

export class AdminSearchQueryDto {
  @IsString()
  @MaxLength(100)
  q!: string;
}

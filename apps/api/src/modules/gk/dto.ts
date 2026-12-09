import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { MAX_FACT_LENGTH, MAX_IMPORT } from './gk';

export class FactDto {
  @IsString()
  @MaxLength(MAX_FACT_LENGTH)
  en!: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_FACT_LENGTH)
  ml?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  /** Publish at once; otherwise it stays a draft. */
  @IsOptional()
  @IsBoolean()
  publish?: boolean;
}

export class ImportFactsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT)
  @ValidateNested({ each: true })
  @Type(() => FactDto)
  facts!: FactDto[];
}

export class UpdateFactDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_FACT_LENGTH)
  en?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_FACT_LENGTH)
  ml?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsBoolean()
  publish?: boolean;
}

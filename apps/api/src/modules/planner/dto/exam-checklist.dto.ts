import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ChecklistTextDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  en: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  ml: string;
}

export class ChecklistSectionDto {
  @ValidateNested()
  @Type(() => ChecklistTextDto)
  title: ChecklistTextDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ChecklistTextDto)
  items: ChecklistTextDto[];
}

export class SaveExamChecklistDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => ChecklistSectionDto)
  sections: ChecklistSectionDto[];
}

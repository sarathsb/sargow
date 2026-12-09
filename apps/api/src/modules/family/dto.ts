import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ConsentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  consentVersion!: string;
}

export class CreateManagedChildDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsInt()
  @Min(2000)
  @Max(2100)
  birthYear!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  consentVersion!: string;
}

export class SetPinDto {
  @IsString()
  @MaxLength(12)
  pin!: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  currentPin?: string;

  /** Instead of the current PIN, when it is forgotten. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}

export class PinDto {
  @IsString()
  @MaxLength(12)
  pin!: string;
}

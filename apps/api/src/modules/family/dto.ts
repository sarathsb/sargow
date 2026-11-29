import { IsString, MaxLength, MinLength } from 'class-validator';

export class ConsentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  consentVersion!: string;
}

import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DoubtQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  q!: string;

  /** The chapter the learner asked from; its matches come first. */
  @IsOptional()
  @IsUUID()
  topicId?: string;
}

import { CommentStatus } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @Matches(/\S/, { message: 'body must not be empty' })
  @MaxLength(1000)
  body!: string;
}

export class ModerateCommentDto {
  @IsEnum(CommentStatus)
  status!: CommentStatus;
}

export class CommentQueryDto {
  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;
}

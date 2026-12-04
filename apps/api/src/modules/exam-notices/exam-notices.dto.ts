import { ExamNoticeKind } from '@prisma/client';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsLocalizedText } from '../../common/localized';

export class SaveNoticeDto {
  @IsOptional()
  @IsUUID()
  examId?: string | null;

  @IsIn(Object.values(ExamNoticeKind))
  kind!: ExamNoticeKind;

  @IsLocalizedText({ max: 300, requireEn: true })
  title!: Record<string, string>;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  sourceUrl?: string | null;

  @IsBoolean()
  published!: boolean;
}

export class NoticeQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackSlug?: string;
}

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsLocalizedText } from '../../common/localized';

export const CARD_KINDS = ['FLASH', 'ANSWER', 'VIVA'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export class CardQueryDto {
  @IsUUID()
  topicId!: string;

  @IsIn(CARD_KINDS)
  kind!: CardKind;
}

export class DeckQueryDto {
  @IsString()
  @MaxLength(120)
  trackSlug!: string;

  @IsIn(CARD_KINDS)
  kind!: CardKind;
}

export class CardDto {
  @IsLocalizedText({ max: 1000, requireEn: true })
  front!: Record<string, string>;

  @IsLocalizedText({ max: 4000, requireEn: true })
  back!: Record<string, string>;

  /** Answer practice: what the question is worth. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  marks?: number;

  /** A map or diagram to name a part of. */
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  imageUrl?: string;
}

export class AddCardsDto {
  @IsUUID()
  topicId!: string;

  @IsIn(CARD_KINDS)
  kind!: CardKind;

  @IsBoolean()
  published!: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CardDto)
  cards!: CardDto[];
}

export class PublishCardDto {
  @IsBoolean()
  published!: boolean;
}

export class ReviewCardDto {
  @IsBoolean()
  known!: boolean;
}

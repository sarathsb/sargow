import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { MAX_POINTS } from './written-spec';
import { WrittenService } from './written.service';

export class WrittenListQuery {
  @IsUUID()
  topicId!: string;
}

export class WrittenAnswerDto {
  @IsString()
  @MaxLength(5000)
  text!: string;
}

export class WrittenCheckDto {
  @IsArray()
  @ArrayMaxSize(MAX_POINTS)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(MAX_POINTS - 1, { each: true })
  pointsHit!: number[];
}

/** Written-answer practice: write, compare with the model answer, self-mark. */
@ApiTags('written')
@ApiBearerAuth()
@RequiresConsent()
@Controller('written')
export class WrittenController {
  constructor(private readonly written: WrittenService) {}

  @Get()
  list(@Query() q: WrittenListQuery, @CurrentUser() user: { id: string }) {
    return this.written.list(q.topicId, user.id);
  }

  @Get(':id')
  get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.written.get(id, user.id);
  }

  @Post(':id/answer')
  answer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WrittenAnswerDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.written.answer(id, user.id, dto.text);
  }

  @Post(':id/check')
  check(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WrittenCheckDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.written.selfCheck(id, user.id, dto.pointsHit);
  }
}

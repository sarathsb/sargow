import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Public } from '../../common/decorators/auth.decorators';
import { GuestQuizService } from './guest-quiz.service';

class GuestAnswerDto {
  @IsUUID()
  questionId!: string;

  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];
}

class GuestCheckDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => GuestAnswerDto)
  answers!: GuestAnswerDto[];
}

@ApiTags('public')
@Controller('public/daily')
export class GuestQuizController {
  constructor(private readonly guest: GuestQuizService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get()
  get() {
    return this.guest.get();
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/check')
  check(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GuestCheckDto) {
    return this.guest.check(id, dto.answers);
  }
}

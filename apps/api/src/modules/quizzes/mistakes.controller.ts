import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { MistakesService } from './mistakes.service';

class MistakeAnswerDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];
}

/** The signed-in learner's own mistake book. */
@ApiTags('mistakes')
@ApiBearerAuth()
@Controller('me/mistakes')
export class MistakesController {
  constructor(private readonly mistakes: MistakesService) {}

  @Get()
  list(@CurrentUser() user: { id: string }) {
    return this.mistakes.list(user.id);
  }

  @Post(':questionId/answer')
  answer(
    @CurrentUser() user: { id: string },
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() dto: MistakeAnswerDto,
  ) {
    return this.mistakes.answer(user.id, questionId, dto.selectedKeys);
  }
}

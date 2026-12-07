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
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { QuestionsService } from './questions.service';

export class PyqQueryDto {
  @IsUUID()
  topicId!: string;
}

export class MostAskedQueryDto {
  @IsString()
  @MaxLength(120)
  trackSlug!: string;
}

export class PastPracticeQueryDto {
  @IsString()
  @MaxLength(120)
  trackSlug!: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number;
}

export class CheckPastDto {
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];
}

@ApiTags('questions')
@ApiBearerAuth()
@Controller('questions/pyq')
export class PyqController {
  constructor(private readonly questions: QuestionsService) {}

  @Get('practice')
  practice(
    @Query() query: PastPracticeQueryDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.questions.pastPractice(query, user.id);
  }

  @Post(':id/check')
  check(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckPastDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.questions.checkPast(id, dto.selectedKeys, user.id);
  }

  @Get('most-asked')
  mostAsked(@Query() query: MostAskedQueryDto) {
    return this.questions.mostAsked(query.trackSlug);
  }

  @Get()
  list(@Query() query: PyqQueryDto, @CurrentUser() user: { id: string }) {
    return this.questions.listPyq(query.topicId, user.id);
  }
}

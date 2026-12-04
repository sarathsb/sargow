import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, IsUUID, MaxLength } from 'class-validator';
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

@ApiTags('questions')
@ApiBearerAuth()
@Controller('questions/pyq')
export class PyqController {
  constructor(private readonly questions: QuestionsService) {}

  @Get('most-asked')
  mostAsked(@Query() query: MostAskedQueryDto) {
    return this.questions.mostAsked(query.trackSlug);
  }

  @Get()
  list(@Query() query: PyqQueryDto, @CurrentUser() user: { id: string }) {
    return this.questions.listPyq(query.topicId, user.id);
  }
}

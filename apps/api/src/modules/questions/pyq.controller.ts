import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { QuestionsService } from './questions.service';

export class PyqQueryDto {
  @IsUUID()
  topicId!: string;
}

@ApiTags('questions')
@ApiBearerAuth()
@Controller('questions/pyq')
export class PyqController {
  constructor(private readonly questions: QuestionsService) {}

  @Get()
  list(@Query() query: PyqQueryDto, @CurrentUser() user: { id: string }) {
    return this.questions.listPyq(query.topicId, user.id);
  }
}

import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { CreateQuestionReportDto } from './dto/question-report.dto';
import { QuestionReportsService } from './question-reports.service';

@ApiTags('questions')
@ApiBearerAuth()
@Controller('questions')
export class QuestionReportsController {
  constructor(private readonly reports: QuestionReportsService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/reports')
  create(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateQuestionReportDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.reports.create(user.id, id, dto);
  }
}

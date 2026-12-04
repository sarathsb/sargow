import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  BulkPublishQuestionsDto,
  CreateQuestionDto,
  ImportQuestionsDto,
  QuestionQueryDto,
  UpdateQuestionDto,
} from './dto/question.dto';
import { CloseQuestionReportsDto } from './dto/question-report.dto';
import { QuestionReportsService } from './question-reports.service';
import { QuestionsService } from './questions.service';

type AuthUser = { id: string };

@ApiTags('admin-questions')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/questions')
export class AdminQuestionsController {
  constructor(
    private readonly questions: QuestionsService,
    private readonly questionReports: QuestionReportsService,
  ) {}

  @RequirePermissions('question.read')
  @Get(':id/reports')
  reports(@Param('id', ParseUUIDPipe) id: string) {
    return this.questionReports.listOpen(id);
  }

  @RequirePermissions('question.update')
  @Post(':id/reports/close')
  closeReports(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseQuestionReportsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questionReports.close(id, dto.status, user.id);
  }

  @RequirePermissions('question.create')
  @Post('import')
  import(@Body() dto: ImportQuestionsDto, @CurrentUser() user: AuthUser) {
    return this.questions.importQuestions(dto, user.id);
  }

  @RequirePermissions('question.update', 'question.approve', 'question.publish')
  @Post('bulk-publish')
  bulkPublish(
    @Body() dto: BulkPublishQuestionsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.bulkPublish(dto.ids, user.id);
  }

  @RequirePermissions('question.read')
  @Get()
  list(@Query() query: QuestionQueryDto) {
    return this.questions.list(query);
  }

  @RequirePermissions('question.read')
  @Get(':id/duplicates')
  duplicates(@Param('id', ParseUUIDPipe) id: string) {
    return this.questions.findDuplicates(id);
  }

  @RequirePermissions('question.read')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.questions.getById(id);
  }

  @RequirePermissions('question.create')
  @Post()
  create(@Body() dto: CreateQuestionDto, @CurrentUser() user: AuthUser) {
    return this.questions.create(dto, user.id);
  }

  @RequirePermissions('question.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.update(id, dto, user.id);
  }

  @RequirePermissions('question.archive')
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.softDelete(id, user.id);
  }

  @RequirePermissions('question.update')
  @Post(':id/submit-for-review')
  submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.submitForReview(id, user.id);
  }

  @RequirePermissions('question.approve')
  @Post(':id/approve')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.approve(id, user.id);
  }

  @RequirePermissions('question.publish')
  @Post(':id/publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.publish(id, user.id);
  }

  @RequirePermissions('question.publish')
  @Post(':id/unpublish')
  unpublish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.unpublish(id, user.id);
  }

  @RequirePermissions('question.archive')
  @Post(':id/archive')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.questions.archive(id, user.id);
  }
}

import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { Caller } from '../content-admin/content-admin.service';
import { AssessmentResultsService } from './assessment-results.service';
import { AssessmentsService } from './assessments.service';
import {
  ASSESSMENT_KINDS,
  type AssessmentKind,
  GenerateDto,
  LeaderboardQueryDto,
  LeaderboardUserDto,
  QuestionPickerQueryDto,
  SaveAssessmentDto,
  SaveItemsDto,
} from './dto';

type User = { id: string; roles?: string[]; permissions?: string[] };
const caller = (u: User, req: Request): Caller => ({ ...u, ip: req.ip });
function kindOf(raw: string): AssessmentKind {
  if (!(ASSESSMENT_KINDS as readonly string[]).includes(raw))
    throw new NotFoundException('Unknown test type');
  return raw as AssessmentKind;
}

/**
 * Quiz and mock-test builder, results and analytics, and leaderboard
 * moderation. Lists and the review steps live under admin/content/{quizzes,mocks}.
 * Permissions (question.read, quiz.create, leaderboard.manage) are checked in the services.
 */
@ApiTags('admin-assessments')
@ApiBearerAuth()
@Controller('admin')
export class AssessmentsController {
  constructor(
    private readonly builder: AssessmentsService,
    private readonly results: AssessmentResultsService,
  ) {}

  @Post('assessments/:kind')
  create(
    @Param('kind') kind: string,
    @Body() dto: SaveAssessmentDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.create(kindOf(kind), dto, caller(u, req));
  }

  @Get('assessments/:kind/:id')
  detail(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.detail(kindOf(kind), id, caller(u, req));
  }

  @Patch('assessments/:kind/:id')
  update(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveAssessmentDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.update(kindOf(kind), id, dto, caller(u, req));
  }

  @Put('assessments/:kind/:id/items')
  items(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveItemsDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.saveItems(kindOf(kind), id, dto, caller(u, req));
  }

  @Get('assessments/:kind/:id/questions')
  picker(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: QuestionPickerQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.pickerQuestions(kindOf(kind), id, q, caller(u, req));
  }

  @Post('assessments/:kind/:id/generate')
  generate(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GenerateDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.generate(kindOf(kind), id, dto, caller(u, req));
  }

  @Post('assessments/:kind/:id/duplicate')
  duplicate(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.builder.duplicate(kindOf(kind), id, caller(u, req));
  }

  @Get('assessments/:kind/:id/results')
  resultsList(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginationQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.results.results(kindOf(kind), id, q, caller(u, req));
  }

  @Get('assessments/:kind/:id/analytics')
  analytics(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.results.analytics(kindOf(kind), id, caller(u, req));
  }

  @Get('leaderboards')
  leaderboard(
    @Query() q: LeaderboardQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.results.leaderboard(q, caller(u, req));
  }

  @Post('leaderboards/recompute')
  recompute(
    @Body() q: LeaderboardQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.results.recompute(q, caller(u, req));
  }

  @Patch('leaderboards/users/:userId')
  moderate(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: LeaderboardUserDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.results.moderateUser(userId, dto, caller(u, req));
  }
}

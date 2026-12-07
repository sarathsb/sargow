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
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TtlCache } from '../../common/cache/ttl-cache';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { QuizzesService } from './quizzes.service';
import { KERALA_DISTRICTS } from '../leaderboards/districts';
import { DailyRankingService } from './daily-ranking.service';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';

class AnswerDto {
  @IsUUID()
  questionId!: string;

  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];

  @IsOptional()
  @IsBoolean()
  markedForReview?: boolean;
}

class CheckAnswerDto {
  @IsUUID()
  attemptId!: string;

  @IsUUID()
  questionId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  selectedKeys!: string[];
}

class SubmitQuizDto {
  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];
}

class OfflineSubmitDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];

  /** When the learner started and finished on the phone (kept in range). */
  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsDateString()
  finishedAt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_592_000)
  timeTakenSec?: number;
}

class SaveProgressDto {
  @IsUUID()
  attemptId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];
}

export class QuizListQueryDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  /** 1-based page; default 1. Clients that ignore paging still get the first 50. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

class RankingQueryDto {
  @IsOptional()
  @IsIn(KERALA_DISTRICTS)
  district?: string;
}

@ApiTags('quizzes')
@Controller('quizzes')
export class QuizzesController {
  /** The public list is the same for everyone. A newly published or archived quiz shows within 30 s. */
  private readonly listCache = new TtlCache<
    Awaited<ReturnType<QuizzesService['listPublished']>>
  >(30_000);

  constructor(
    private readonly quizzes: QuizzesService,
    private readonly rankings: DailyRankingService,
  ) {}

  @Public()
  @Get('daily')
  daily(@Query('examId') examId?: string) {
    return this.quizzes.getDaily(examId);
  }

  @RequiresConsent()
  @Get(':id/ranking')
  ranking(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: RankingQueryDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.rankings.ranking(id, user.id, query.district);
  }

  @Public()
  @Get('current-affairs')
  currentAffairs(@Query('examId') examId?: string) {
    return this.quizzes.getCurrentAffairs(examId);
  }

  @Public()
  @Get()
  list(@Query() query: QuizListQueryDto) {
    const { examId, subjectId, topicId, page, limit } = query;
    return this.listCache.get(
      JSON.stringify([examId, subjectId, topicId, page, limit]),
      () => this.quizzes.listPublished(query),
    );
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user?: { id: string }) {
    return this.quizzes.getById(id, user?.id);
  }

  @ApiBearerAuth()
  @Post(':id/start')
  start(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.quizzes.start(user.id, id);
  }

  @ApiBearerAuth()
  @Post(':id/progress')
  saveProgress(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: SaveProgressDto,
  ) {
    return this.quizzes.saveProgress(user.id, id, dto.attemptId, dto.answers);
  }

  /** Instant feedback: checks one answer and locks it. */
  @ApiBearerAuth()
  @Post(':id/check')
  check(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CheckAnswerDto,
  ) {
    return this.quizzes.checkAnswer(
      user.id,
      id,
      dto.attemptId,
      dto.questionId,
      dto.selectedKeys,
    );
  }

  /** Downloads the questions to answer offline (never the key). */
  @ApiBearerAuth()
  @Post(':id/offline')
  offlinePack(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.quizzes.offlinePack(user.id, id);
  }

  /** Answers played offline, scored here. Safe to retry. */
  @ApiBearerAuth()
  @Post('offline/:packId/submit')
  submitOffline(
    @Param('packId', ParseUUIDPipe) packId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: OfflineSubmitDto,
  ) {
    return this.quizzes.submitOffline(user.id, packId, dto);
  }

  @ApiBearerAuth()
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: SubmitQuizDto,
  ) {
    return this.quizzes.submit(user.id, id, dto.answers, {
      attemptId: dto.attemptId,
    });
  }

  @ApiBearerAuth()
  @Get(':id/attempts/:attemptId/review')
  review(
    @Param('id') id: string,
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.quizzes.getAttemptReview(user.id, id, attemptId);
  }
}

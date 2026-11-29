import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { QuizzesService } from './quizzes.service';

class AnswerDto {
  @IsUUID()
  questionId!: string;

  @IsArray()
  @IsString({ each: true })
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
}

@ApiTags('quizzes')
@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly quizzes: QuizzesService) {}

  @Public()
  @Get('daily')
  daily(@Query('examId') examId?: string) {
    return this.quizzes.getDaily(examId);
  }

  @Public()
  @Get()
  list(@Query() query: QuizListQueryDto) {
    return this.quizzes.listPublished(query);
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

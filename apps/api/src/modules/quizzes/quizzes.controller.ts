import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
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
  get(@Param('id') id: string) {
    return this.quizzes.getById(id);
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

import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { MockTestsService } from './mock-tests.service';

class MockListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsString()
  examSlug?: string;

  @IsOptional()
  @IsIn(['PREVIOUS', 'MODEL', 'ANY'])
  paperType?: string;
}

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

class SubmitMockDto {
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

@ApiTags('mock-tests')
@Controller('mock-tests')
export class MockTestsController {
  constructor(private readonly mockTests: MockTestsService) {}

  @Public()
  @Get()
  list(@Query() query: MockListQueryDto) {
    return this.mockTests.list(query, query);
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string) {
    return this.mockTests.get(id);
  }

  @ApiBearerAuth()
  @Post(':id/start')
  start(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.mockTests.start(user.id, id);
  }

  @ApiBearerAuth()
  @Post(':id/progress')
  saveProgress(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: SaveProgressDto,
  ) {
    return this.mockTests.saveProgress(user.id, id, dto.attemptId, dto.answers);
  }

  @ApiBearerAuth()
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
    @Body() dto: SubmitMockDto,
  ) {
    return this.mockTests.submit(user.id, id, dto.answers, {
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
    return this.mockTests.getAttemptReview(user.id, id, attemptId);
  }
}

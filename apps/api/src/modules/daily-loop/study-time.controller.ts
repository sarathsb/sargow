import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { StudyTimeService } from './study-time.service';

export class StudyTimeDto {
  @IsInt()
  @Min(1)
  @Max(60)
  seconds!: number;

  @IsOptional()
  @IsUUID()
  topicId?: string;
}

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class StudyTimeController {
  constructor(private readonly studyTime: StudyTimeService) {}

  @Post('study-time')
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  addStudyTime(@CurrentUser() user: { id: string }, @Body() dto: StudyTimeDto) {
    return this.studyTime.addSeconds(user.id, dto);
  }
}

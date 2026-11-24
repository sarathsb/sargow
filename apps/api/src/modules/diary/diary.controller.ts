import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { DiaryService } from './diary.service';

type AuthUser = { id: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SaveDiaryDto {
  // The service enforces the real limit (300 letters); this stops huge payloads.
  @IsOptional() @IsString() @MaxLength(1200) learned?: string;
  @IsOptional() @IsString() @MaxLength(1200) hard?: string;
  @IsOptional() @IsString() @MaxLength(1200) good?: string;
}

@ApiTags('diary')
@ApiBearerAuth()
@Controller('me/diary')
export class DiaryController {
  constructor(private readonly diary: DiaryService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    return this.diary.list(user.id, limit ? Number(limit) || 30 : 30);
  }

  @Put(':date')
  save(
    @CurrentUser() user: AuthUser,
    @Param('date') date: string,
    @Body() dto: SaveDiaryDto,
  ) {
    return this.diary.save(user.id, DATE.test(date) ? date : 'bad', dto);
  }

  @Delete(':date')
  async remove(@CurrentUser() user: AuthUser, @Param('date') date: string) {
    if (DATE.test(date)) await this.diary.remove(user.id, date);
    return { deleted: true };
  }
}

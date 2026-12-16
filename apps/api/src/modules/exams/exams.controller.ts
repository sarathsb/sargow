import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ExamsService } from './exams.service';
import { GroupsService } from './groups.service';

export class ExamListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  level?: string;
}

@ApiTags('exams')
@Controller('exams')
export class ExamsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly groups: GroupsService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: ExamListQueryDto) {
    return this.exams.list(query);
  }

  /** Levels that have published content (declared before :slug so it is not read as a slug). */
  @Public()
  @Get('levels')
  levels() {
    return this.exams.levels();
  }

  /** Every group learners may see, with or without content (for pickers). */
  @Public()
  @Get('groups')
  async allGroups() {
    return { items: await this.groups.list(true) };
  }

  @Public()
  @Get(':slug')
  async get(@Param('slug') slug: string) {
    const exam = await this.exams.getBySlug(slug);
    if (!exam) throw new NotFoundException('Exam not found');
    return exam;
  }
}

import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ExamsService } from './exams.service';

@ApiTags('exams')
@Controller('exams')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Public()
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.exams.list(query);
  }

  @Public()
  @Get(':slug')
  async get(@Param('slug') slug: string) {
    const exam = await this.exams.getBySlug(slug);
    if (!exam) throw new NotFoundException('Exam not found');
    return exam;
  }
}

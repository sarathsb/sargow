import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import {
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { StudyMaterialsService } from './study-materials.service';

export class StudyMaterialListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;
}

@ApiTags('study-materials')
@Controller('study-materials')
export class StudyMaterialsController {
  constructor(private readonly materials: StudyMaterialsService) {}

  @Public()
  @Get()
  list(@Query() query: StudyMaterialListQueryDto) {
    return this.materials.list(query, query.examId, query.topicId);
  }

  /** Detail requires auth so premium media can be entitlement-gated. */
  @ApiBearerAuth()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.materials.get(id, user.id);
  }
}

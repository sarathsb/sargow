import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { BadgesService } from './badges.service';
import { ProgressService } from './progress.service';

@ApiTags('progress')
@ApiBearerAuth()
@Controller('progress')
export class ProgressController {
  constructor(
    private readonly progress: ProgressService,
    private readonly badges: BadgesService,
  ) {}

  @Get()
  overview(@CurrentUser() user: { id: string }) {
    return this.progress.getOverview(user.id);
  }

  /** Badge catalogue with the learner's progress; awards newly earned badges (FR-LDR-04). */
  @Get('badges')
  listBadges(@CurrentUser() user: { id: string }) {
    return this.badges.list(user.id);
  }
}

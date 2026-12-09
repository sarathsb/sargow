import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { LeaguesService } from './leagues.service';

@ApiTags('leagues')
@ApiBearerAuth()
@Controller('leagues')
export class LeaguesController {
  constructor(private readonly leagues: LeaguesService) {}

  /** This week's group, standings and the learner's tier. */
  @Get('me')
  mine(@CurrentUser() user: { id: string }) {
    return this.leagues.mine(user.id);
  }
}

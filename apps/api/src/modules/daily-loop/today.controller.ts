import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { TodayService } from './today.service';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class TodayController {
  constructor(private readonly today: TodayService) {}

  @Get('today')
  getToday(@CurrentUser() user: { id: string }) {
    return this.today.forStudent(user.id);
  }
}

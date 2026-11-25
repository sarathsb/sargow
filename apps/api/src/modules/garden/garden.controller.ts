import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { GardenService } from './garden.service';

@ApiTags('garden')
@ApiBearerAuth()
@Controller('me')
export class GardenController {
  constructor(private readonly garden: GardenService) {}

  @Get('garden')
  get(@CurrentUser() user: { id: string }) {
    return this.garden.get(user.id);
  }
}

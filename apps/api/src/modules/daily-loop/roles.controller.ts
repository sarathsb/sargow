import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { RolesService } from './roles.service';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get('roles')
  getRoles(@CurrentUser() user: { id: string }) {
    return this.roles.getRoles(user.id);
  }
}

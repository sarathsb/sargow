import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminRolesController } from './admin-roles.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

@Module({
  controllers: [AdminController, AdminUsersController, AdminRolesController],
  providers: [AdminUsersService],
})
export class AdminModule {}

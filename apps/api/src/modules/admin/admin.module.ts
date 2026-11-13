import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminInstitutesController } from './admin-institutes.controller';
import { AdminInstitutesService } from './admin-institutes.service';
import { AdminRolesController } from './admin-roles.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminDashboardService } from './admin-dashboard.service';

@Module({
  controllers: [
    AdminController,
    AdminInstitutesController,
    AdminUsersController,
    AdminRolesController,
  ],
  providers: [AdminUsersService, AdminInstitutesService, AdminDashboardService],
})
export class AdminModule {}

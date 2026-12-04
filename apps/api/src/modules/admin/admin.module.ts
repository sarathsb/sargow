import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminInstitutesController } from './admin-institutes.controller';
import { AdminInstitutesService } from './admin-institutes.service';
import { MailService } from '../engage/mail.service';
import { AdminSecurityController } from './admin-security.controller';
import { AdminSecurityService } from './admin-security.service';
import { AdminRolesController } from './admin-roles.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminMetricsController } from './admin-metrics.controller';
import { AdminMetricsService } from './admin-metrics.service';
import { AdminSavedViewsService } from './admin-saved-views.service';
import { AdminSearchService } from './admin-search.service';
import { AdminWorkspaceController } from './admin-workspace.controller';

@Module({
  controllers: [
    AdminController,
    AdminInstitutesController,
    AdminUsersController,
    AdminRolesController,
    AdminSecurityController,
    AdminMetricsController,
    AdminWorkspaceController,
  ],
  providers: [
    AdminUsersService,
    AdminSecurityService,
    MailService,
    AdminInstitutesService,
    AdminDashboardService,
    AdminMetricsService,
    AdminSearchService,
    AdminSavedViewsService,
  ],
})
export class AdminModule {}

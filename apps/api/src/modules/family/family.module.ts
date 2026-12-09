import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FamilyController } from './family.controller';
import { FamilyService } from './family.service';
import { ManagedChildrenService } from './managed-children.service';

@Module({
  imports: [NotificationsModule, AuthModule],
  controllers: [FamilyController],
  providers: [FamilyService, ManagedChildrenService],
  exports: [FamilyService],
})
export class FamilyModule {}

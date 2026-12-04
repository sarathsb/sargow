import { Body, Controller, Get, Put } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { NotificationSettingsDto } from './dto/notification-settings.dto';
import { NotificationSettingsService } from './notification-settings.service';

@Controller('admin/notification-settings')
export class NotificationSettingsController {
  constructor(
    private readonly settings: NotificationSettingsService,
  ) {}

  @RequirePermissions('campaign.manage')
  @Get()
  async get() {
    return {
      settings: await this.settings.get(),
      pushConfigured: Boolean(
        process.env.FCM_PROJECT_ID && process.env.FCM_SERVICE_ACCOUNT_JSON,
      ),
    };
  }

  @RequirePermissions('campaign.manage')
  @Put()
  async put(@Body() dto: NotificationSettingsDto) {
    return { settings: await this.settings.save(dto) };
  }
}

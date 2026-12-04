import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { Request } from 'express';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { SystemService } from './system.service';

class MessageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  en!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  ml?: string;
}

class MaintenanceDto {
  @IsBoolean()
  enabled!: boolean;

  @ValidateNested()
  @Type(() => MessageDto)
  message!: MessageDto;
}

class GeneralDto {
  @ValidateIf((o: GeneralDto) => o.supportEmail !== '')
  @IsEmail()
  supportEmail!: string;
}

class UpdateSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => MaintenanceDto)
  maintenance?: MaintenanceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GeneralDto)
  general?: GeneralDto;
}

@ApiTags('system')
@Controller()
export class SystemController {
  constructor(private readonly system: SystemService) {}

  /** What the apps show while the API is closed. */
  @Public()
  @Get('public/maintenance')
  async maintenance() {
    return (await this.system.settings()).maintenance;
  }

  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('settings.manage')
  @Get('admin/settings')
  get() {
    return this.system.get();
  }

  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('settings.manage')
  @Patch('admin/settings')
  update(
    @Body() dto: UpdateSettingsDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.system.update(dto, {
      id: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 300),
    });
  }
}

import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PARTNER_KINDS } from './nickname';
import { PartnerService } from './partner.service';

type AuthUser = { id: string };

export class SavePartnerDto {
  @IsIn([...PARTNER_KINDS])
  kind!: (typeof PARTNER_KINDS)[number];

  /** Length and characters are enforced by checkNickname; this only stops huge payloads. */
  @IsString()
  @MaxLength(60)
  nickname!: string;
}

@ApiTags('partner')
@ApiBearerAuth()
@Controller('me/partner')
export class PartnerController {
  constructor(private readonly partner: PartnerService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.partner.get(user.id);
  }

  @Put()
  save(@CurrentUser() user: AuthUser, @Body() dto: SavePartnerDto) {
    return this.partner.save(user.id, dto);
  }
}

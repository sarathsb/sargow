import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PARTNER_KINDS } from './nickname';
import { PartnerService } from './partner.service';
import { PROMISE_TRIGGERS } from './promise';

type AuthUser = { id: string };

export class SavePartnerDto {
  @IsIn([...PARTNER_KINDS])
  kind!: (typeof PARTNER_KINDS)[number];

  /** Length and characters are enforced by checkNickname; this only stops huge payloads. */
  @IsString()
  @MaxLength(60)
  nickname!: string;
}

export class SavePromiseDto {
  @IsIn([...PROMISE_TRIGGERS])
  trigger!: (typeof PROMISE_TRIGGERS)[number];

  @IsInt()
  minutes!: number;
}

@ApiTags('partner')
@ApiBearerAuth()
@Controller('me')
export class PartnerController {
  constructor(private readonly partner: PartnerService) {}

  @Get('partner')
  get(@CurrentUser() user: AuthUser) {
    return this.partner.get(user.id);
  }

  @Put('partner')
  save(@CurrentUser() user: AuthUser, @Body() dto: SavePartnerDto) {
    return this.partner.save(user.id, dto);
  }

  @Put('promise')
  savePromise(@CurrentUser() user: AuthUser, @Body() dto: SavePromiseDto) {
    return this.partner.savePromise(user.id, dto);
  }

  @Delete('promise')
  clearPromise(@CurrentUser() user: AuthUser) {
    return this.partner.clearPromise(user.id);
  }
}

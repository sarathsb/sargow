import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ReferralsService } from './referrals.service';

class RedeemDto {
  @IsString()
  @Length(4, 16)
  code!: string;
}

@ApiTags('referrals')
@ApiBearerAuth()
@Controller('referrals')
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  /** The learner's own code and what it has earned. */
  @Get('me')
  mine(@CurrentUser() user: { id: string }) {
    return this.referrals.mine(user.id);
  }

  @Post('redeem')
  redeem(@CurrentUser() user: { id: string }, @Body() dto: RedeemDto) {
    return this.referrals.redeem(user.id, dto.code);
  }
}

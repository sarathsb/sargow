import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { AdultOnly } from '../../common/decorators/requires-consent.decorator';
import { SubscriptionsService } from './subscriptions.service';

class CreateSubscriptionDto {
  @IsString()
  planCode!: string;

  @IsOptional()
  @IsString()
  couponCode?: string;

  /** ONE_TIME (default): pay once for a fixed period. AUTOPAY: renews by mandate. */
  @IsOptional()
  @IsIn(['ONE_TIME', 'AUTOPAY'])
  mode?: 'ONE_TIME' | 'AUTOPAY';
}

@ApiTags('subscription')
@Controller('subscription')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Public()
  @Get('plans')
  plans() {
    return this.subscriptions.listPlans();
  }

  @ApiBearerAuth()
  @Get()
  mine(@CurrentUser() user: { id: string }) {
    return this.subscriptions.getMine(user.id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @AdultOnly()
  @Post('create')
  create(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptions.createCheckout(
      user.id,
      dto.planCode,
      dto.couponCode,
      dto.mode,
    );
  }

  @ApiBearerAuth()
  @Post('autopay/cancel')
  cancelAutopay(@CurrentUser() user: { id: string }) {
    return this.subscriptions.cancelAutopay(user.id);
  }
}

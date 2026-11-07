import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, IsUUID } from 'class-validator';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PaymentsService } from './payments.service';

class VerifyPaymentDto {
  @IsUUID()
  paymentId!: string;

  @IsString()
  providerPaymentId!: string;

  @IsString()
  providerSignature!: string;
}

type AuthUser = { id: string; roles?: string[] };

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /**
   * Platform-admin only. `analytics.read` alone is not enough — prevents
   * cross-tenant payment PII leakage via optional organizationId query.
   */
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('analytics.read')
  @Get('reconcile')
  reconcile(
    @CurrentUser() user: AuthUser,
    @Query('organizationId') organizationId?: string,
    @Query('limit') limit?: string,
  ) {
    const isPlatformAdmin = (user.roles ?? []).some((r) =>
      ['SUPER_ADMIN', 'ADMIN'].includes(r),
    );
    if (!isPlatformAdmin) {
      throw new ForbiddenException(
        'Payment reconciliation requires platform admin',
      );
    }
    return this.payments.reconcile({
      organizationId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('verify')
  verify(@CurrentUser() user: AuthUser, @Body() dto: VerifyPaymentDto) {
    return this.payments.verifyClientPayment({
      ...dto,
      actorUserId: user.id,
      actorRoles: user.roles ?? [],
    });
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('webhooks/razorpay')
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string | undefined,
  ) {
    const rawBody = req.rawBody;
    if (!rawBody) {
      throw new BadRequestException(
        'Raw request body required for webhook verification',
      );
    }
    const raw =
      typeof rawBody === 'string'
        ? rawBody
        : Buffer.from(rawBody).toString('utf8');
    return this.payments.handleWebhook(raw, signature);
  }
}

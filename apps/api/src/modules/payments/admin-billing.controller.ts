import { RequireReauth } from '../../common/guards/reauth.guard';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import {
  CancelSubscriptionDto,
  ExtendSubscriptionDto,
  PaymentListQueryDto,
  RefundDto,
  SavePlanDto,
  SubscriptionListQueryDto,
} from './billing.dto';
import { BillingService, type Caller } from './billing.service';

type User = { id: string; roles?: string[]; permissions?: string[] };
const caller = (u: User, req: Request): Caller => ({ ...u, ip: req.ip });

export function sendPdf(
  res: Response,
  file: { filename: string; pdf: Buffer },
) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.filename}"`,
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(file.pdf);
}

/**
 * Plans, transactions, refunds, subscriptions and receipts. Permissions
 * (subscription.read, plan.manage, payment.read, payment.refund,
 * subscription.manage) are checked in BillingService.
 */
@ApiTags('admin-billing')
@ApiBearerAuth()
@Controller('admin')
export class AdminBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  plans(@CurrentUser() u: User, @Req() req: Request) {
    return this.billing.listPlans(caller(u, req));
  }

  @Post('plans')
  createPlan(
    @Body() dto: SavePlanDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.createPlan(dto, caller(u, req));
  }

  @Patch('plans/:id')
  updatePlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePlanDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.updatePlan(id, dto, caller(u, req));
  }

  @Post('plans/:id/sync-razorpay')
  sync(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.syncPlan(id, caller(u, req));
  }

  @Get('payments')
  payments(
    @Query() q: PaymentListQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.listPayments(q, caller(u, req));
  }

  @Get('payments/:id')
  payment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.payment(id, caller(u, req));
  }

  @RequireReauth()
  @Post('payments/:id/refund')
  refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.refund(id, dto, caller(u, req));
  }

  @Get('payments/:id/receipt.pdf')
  async receipt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendPdf(res, await this.billing.receipt(id, caller(u, req), true));
  }

  @Get('subscriptions')
  subscriptions(
    @Query() q: SubscriptionListQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.listSubscriptions(q, caller(u, req));
  }

  @Post('subscriptions/:id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSubscriptionDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.cancelSubscription(id, dto, caller(u, req));
  }

  @Post('subscriptions/:id/extend')
  extend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendSubscriptionDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.billing.extendSubscription(id, dto, caller(u, req));
  }
}

/** A learner's own receipts (any other id is a 404). */
@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class ReceiptsController {
  constructor(private readonly billing: BillingService) {}

  @Get('mine')
  mine(@CurrentUser() u: User) {
    return this.billing.myPayments(u.id);
  }

  @Get(':id/receipt.pdf')
  async receipt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendPdf(res, await this.billing.receipt(id, caller(u, req), false));
  }
}

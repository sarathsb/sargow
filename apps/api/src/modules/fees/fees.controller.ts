import { RequireReauth } from '../../common/guards/reauth.guard';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import {
  ApplyDiscountDto,
  AssignFeePlanDto,
  CheckoutDto,
  CreateFeePlanDto,
  CreateFeeRefundDto,
  FeeReportQueryDto,
  ManualPaymentDto,
} from './dto/fees.dto';
import { FeesService } from './fees.service';

type AuthUser = { id: string };

class AssignmentQueryDto {
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;
}

@ApiTags('fees')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/fees')
export class FeesController {
  constructor(private readonly fees: FeesService) {}

  @RequireOrgPermissions('fee.read')
  @Get('plans')
  listPlans(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.listPlans(tenant.organizationId);
  }

  @RequireOrgPermissions('fee.manage')
  @Post('plans')
  createPlan(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateFeePlanDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.createPlan(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('fee.read')
  @Get('assignments')
  listAssignments(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AssignmentQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.listAssignments(
      tenant.organizationId,
      tenant,
      query.studentProfileId,
    );
  }

  @RequireOrgPermissions('fee.assign')
  @Post('assignments')
  assignPlan(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: AssignFeePlanDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.assignPlan(tenant.organizationId, dto, user.id, tenant);
  }

  @RequireOrgPermissions('fee.discount')
  @Post('assignments/:assignmentId/discounts')
  applyDiscount(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: ApplyDiscountDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.applyDiscount(
      tenant.organizationId,
      assignmentId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('fee.pay')
  @Post('installments/:installmentId/checkout')
  checkout(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() dto: CheckoutDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.checkout(
      tenant.organizationId,
      installmentId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('fee.collect')
  @Post('installments/:installmentId/manual-payments')
  manualPay(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() dto: ManualPaymentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.manualPay(
      tenant.organizationId,
      installmentId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('fee.read')
  @Get('students/:studentProfileId/ledger')
  studentLedger(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.studentLedger(
      tenant.organizationId,
      studentProfileId,
      tenant,
    );
  }

  @RequireOrgPermissions('fee.report')
  @Get('reports/summary')
  report(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: FeeReportQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.report(tenant.organizationId, query, tenant);
  }

  @RequireOrgPermissions('fee.read')
  @Get('receipts')
  listReceipts(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AssignmentQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.listReceipts(
      tenant.organizationId,
      tenant,
      query.studentProfileId,
    );
  }

  @RequireReauth()
  @RequireOrgPermissions('fee.collect')
  @Post('refunds')
  createRefund(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateFeeRefundDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.fees.createRefund(tenant.organizationId, dto, user.id, tenant);
  }
}

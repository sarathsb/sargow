import { RequireReauth } from '../../common/guards/reauth.guard';
import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CurrentTenant,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import {
  assertCanAccessStudentProfile,
  isOrgWide,
} from '../organizations/tenant-scope';
import { QUEUE_NAMES } from '../queue/queue.constants';
import { QueueService } from '../queue/queue.service';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly queue: QueueService,
  ) {}

  @RequireOrgPermissions('report.dashboard')
  @Get('dashboard')
  dashboard(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.reports.instituteDashboard(tenant.organizationId, tenant);
  }

  @RequireOrgPermissions('report.student')
  @Get('students/:studentProfileId')
  async studentReport(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    const access = await this.reports.studentAccessContext(
      tenant.organizationId,
      studentProfileId,
    );
    if (!access) throw new NotFoundException('Student not found');
    assertCanAccessStudentProfile(tenant, access);
    const report = await this.reports.studentReport(
      tenant.organizationId,
      studentProfileId,
    );
    if (!report) throw new NotFoundException('Student not found');
    return report;
  }

  @RequireOrgPermissions('report.batch')
  @Get('batches/:batchId')
  async batchReport(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    const report = await this.reports.batchReport(
      tenant.organizationId,
      batchId,
      tenant,
    );
    if (!report) throw new NotFoundException('Batch not found');
    return report;
  }

  @RequireOrgPermissions('report.exam')
  @Get('exams')
  examAnalytics(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.reports.examAnalytics(tenant.organizationId, tenant);
  }

  @RequireOrgPermissions('report.dashboard')
  @Get('memberships')
  memberships(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.reports.membershipSummary(tenant.organizationId, tenant);
  }

  @RequireReauth()
  @RequireOrgPermissions('report.export')
  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query('type') type: string | undefined,
    @Res() res: Response,
  ) {
    assertPathOrg(tenant, orgId);
    const kind = (type ?? 'students').toLowerCase();
    const csv =
      kind === 'dashboard'
        ? await this.reports.exportDashboardCsv(tenant.organizationId, tenant)
        : await this.reports.exportStudentsCsv(tenant.organizationId, tenant);
    const filename =
      kind === 'dashboard'
        ? `institute-dashboard-${orgId}.csv`
        : `students-${orgId}.csv`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  /** Queue CSV generation when Redis/BullMQ is enabled; otherwise runs inline. */
  @RequireReauth()
  @RequireOrgPermissions('report.export')
  @Post('export/jobs')
  async enqueueExport(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query('type') type: string | undefined,
  ) {
    assertPathOrg(tenant, orgId);
    const kind =
      (type ?? 'students').toLowerCase() === 'dashboard'
        ? 'dashboard'
        : 'students';

    // Branch/batch scoped exports must stay scoped — never queue org-wide jobs.
    if (!isOrgWide(tenant) || !this.queue.isEnabled()) {
      const csv =
        kind === 'dashboard'
          ? await this.reports.exportDashboardCsv(tenant.organizationId, tenant)
          : await this.reports.exportStudentsCsv(tenant.organizationId, tenant);
      return {
        queued: false,
        inline: true,
        type: kind,
        bytes: Buffer.byteLength(csv, 'utf8'),
        scoped: !isOrgWide(tenant),
      };
    }

    if (!isOrgWide(tenant)) {
      throw new ForbiddenException(
        'Queued exports require organization-wide access',
      );
    }

    const job = await this.queue.enqueue(
      QUEUE_NAMES.REPORTS,
      'export-csv',
      { organizationId: tenant.organizationId, type: kind },
      {
        jobId: `report-${kind}-${tenant.organizationId}-${Date.now()}`,
      },
    );
    return { ...job, type: kind };
  }
}

import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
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
  AssessmentQueryDto,
  CreateQuickQuizDto,
  CreateScheduledAssessmentDto,
  SubmitAssessmentDto,
  UpdateScheduledAssessmentDto,
} from './dto/institute-exam.dto';
import { QuickQuizService } from './quick-quiz.service';
import { ScheduledAssessmentsService } from './scheduled-assessments.service';

type AuthUser = { id: string };

@ApiTags('scheduled-assessments')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/scheduled-assessments')
export class ScheduledAssessmentsController {
  constructor(
    private readonly assessments: ScheduledAssessmentsService,
    private readonly quickQuiz: QuickQuizService,
  ) {}

  @RequireOrgPermissions('assessment.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AssessmentQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.list(tenant.organizationId, tenant, query);
  }

  @RequireOrgPermissions('assessment.read')
  @Get(':assessmentId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.get(tenant.organizationId, assessmentId, tenant);
  }

  @RequireOrgPermissions('assessment.create')
  @Post('quick')
  createQuick(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateQuickQuizDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.quickQuiz.create(tenant.organizationId, dto, user.id, tenant);
  }

  @RequireOrgPermissions('assessment.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateScheduledAssessmentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.create(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('assessment.update')
  @Patch(':assessmentId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Body() dto: UpdateScheduledAssessmentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.update(
      tenant.organizationId,
      assessmentId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('assessment.attempt')
  @Post(':assessmentId/start')
  start(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.start(tenant.organizationId, assessmentId, tenant);
  }

  @RequireOrgPermissions('assessment.attempt')
  @Post(':assessmentId/submit')
  submit(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Body() dto: SubmitAssessmentDto,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.submit(
      tenant.organizationId,
      assessmentId,
      dto,
      tenant,
    );
  }

  @RequireOrgPermissions('assessment.read')
  @Get(':assessmentId/attempts/:attemptId/review')
  review(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.review(
      tenant.organizationId,
      assessmentId,
      attemptId,
      tenant,
    );
  }

  @RequireOrgPermissions('assessment.results')
  @Get(':assessmentId/results')
  results(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.results(
      tenant.organizationId,
      assessmentId,
      tenant,
    );
  }

  @RequireOrgPermissions('notification.send')
  @Post(':assessmentId/results/notify')
  notifyResults(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assessments.notifyResults(
      tenant.organizationId,
      assessmentId,
      tenant,
    );
  }
}

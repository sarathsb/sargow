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
  CreateAssignmentDto,
  GradeSubmissionDto,
  LmsQueryDto,
  SubmitAssignmentDto,
  UpdateAssignmentDto,
  WrittenQuestionQueryDto,
} from './dto/lms.dto';
import { AssignmentsService } from './assignments.service';

type AuthUser = { id: string };

@ApiTags('assignments')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/assignments')
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @RequireOrgPermissions('assignment.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: LmsQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.list(tenant.organizationId, tenant, query);
  }

  @RequireOrgPermissions('assignment.create')
  @Get('written-questions')
  writtenQuestions(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: WrittenQuestionQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.writtenQuestions(query);
  }

  @RequireOrgPermissions('assignment.read')
  @Get(':assignmentId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.get(tenant.organizationId, assignmentId, tenant);
  }

  @RequireOrgPermissions('assignment.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.create(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('assignment.update')
  @Patch(':assignmentId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.update(
      tenant.organizationId,
      assignmentId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('submission.create')
  @Post(':assignmentId/submissions')
  submit(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: SubmitAssignmentDto,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.submit(
      tenant.organizationId,
      assignmentId,
      dto,
      tenant,
    );
  }

  @RequireOrgPermissions('submission.read')
  @Get(':assignmentId/submissions/mine')
  mySubmission(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.mySubmission(
      tenant.organizationId,
      assignmentId,
      tenant,
    );
  }

  @RequireOrgPermissions('assignment.grade')
  @Patch(':assignmentId/submissions/:submissionId/grade')
  grade(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.assignments.grade(
      tenant.organizationId,
      assignmentId,
      submissionId,
      dto,
      user.id,
      tenant,
    );
  }
}

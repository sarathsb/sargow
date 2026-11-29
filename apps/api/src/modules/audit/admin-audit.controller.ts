import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AuditService } from './audit.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

@ApiTags('admin-audit')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('audit.read')
@Controller('admin/audit-logs')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  /** Server-side paged, sorted and filtered audit log (admin list contract). */
  @Get()
  list(@Query() query: ListAuditLogsQueryDto) {
    return this.audit.list(query);
  }

  /** Distinct actions and entity types, for filter dropdowns. */
  @Get('facets')
  facets() {
    return this.audit.facets();
  }
}

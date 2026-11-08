import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AdminInstitutesService } from './admin-institutes.service';
import {
  InstituteLeadsQueryDto,
  InstituteStudentsQueryDto,
} from './dto/admin-institutes.dto';

@ApiTags('admin-institutes')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('organization.read')
@Controller('admin/institutes')
export class AdminInstitutesController {
  constructor(private readonly institutes: AdminInstitutesService) {}

  @Get('overview')
  overview() {
    return this.institutes.overview();
  }

  @Get('students')
  students(@Query() query: InstituteStudentsQueryDto) {
    return this.institutes.students(query);
  }

  @Get('leads')
  leads(@Query() query: InstituteLeadsQueryDto) {
    return this.institutes.leads(query);
  }
}

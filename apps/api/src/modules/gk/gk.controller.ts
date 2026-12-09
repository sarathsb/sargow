import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ImportFactsDto, UpdateFactDto } from './dto';
import { GkService } from './gk.service';

@ApiTags('gk')
@Controller('gk')
export class GkController {
  constructor(private readonly gk: GkService) {}

  /** The fact of the day; public so the home screen can show it before sign-in. */
  @Public()
  @Get('today')
  today() {
    return this.gk.today();
  }
}

@ApiTags('admin-gk')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/gk-facts')
export class AdminGkController {
  constructor(private readonly gk: GkService) {}

  @RequirePermissions('content.read')
  @Get()
  list() {
    return this.gk.list();
  }

  @RequirePermissions('content.create')
  @Post('import')
  import(@Body() dto: ImportFactsDto) {
    return this.gk.import(dto.facts);
  }

  @RequirePermissions('content.update')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFactDto) {
    return this.gk.update(id, dto);
  }

  @RequirePermissions('content.delete')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.gk.remove(id);
  }
}

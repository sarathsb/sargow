import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AdminMetricsService } from './admin-metrics.service';
import {
  MetricsRangeQueryDto,
  MetricsSeriesQueryDto,
} from './dto/admin-metrics.dto';

/** Overview dashboard data. Days are India days; today is always live. */
@ApiTags('admin-metrics')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('analytics.read')
@Controller('admin')
export class AdminMetricsController {
  constructor(private readonly metrics: AdminMetricsService) {}

  @Get('metrics/kpis')
  kpis(@Query() q: MetricsRangeQueryDto) {
    return this.metrics.kpis(q.from, q.to);
  }

  @Get('metrics/series')
  series(@Query() q: MetricsSeriesQueryDto) {
    return this.metrics.series(q.metric, q.from, q.to, q.interval);
  }

  @Get('metrics/top-content')
  topContent(@Query() q: MetricsRangeQueryDto) {
    return this.metrics.topContent(q.from, q.to);
  }

  @Get('activity')
  activity() {
    return this.metrics.activity(20);
  }
}

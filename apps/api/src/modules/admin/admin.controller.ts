import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PrismaService } from '../../prisma/prisma.module';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermissions('analytics.read')
  @Get('dashboard')
  async dashboard() {
    const [users, premium, quizzes, payments, questionsByStatus] =
      await Promise.all([
        this.prisma.user.count({ where: { deletedAt: null } }),
        this.prisma.subscription.count({
          where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
        }),
        this.prisma.attempt.count({
          where: {
            type: 'QUIZ',
            status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
          },
        }),
        this.prisma.payment.aggregate({
          where: { status: 'SUCCESS' },
          _sum: { amountInPaise: true },
        }),
        this.prisma.question.groupBy({
          by: ['status'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
      ]);

    return {
      totalUsers: users,
      premiumUsers: premium,
      quizAttempts: quizzes,
      revenueInPaise: payments._sum.amountInPaise ?? 0,
      questionPipeline: questionsByStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
    };
  }
}

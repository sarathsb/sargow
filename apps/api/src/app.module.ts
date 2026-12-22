import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerOptions } from './common/logging/logger-options';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { ContentAdminModule } from './modules/content-admin/content-admin.module';
import { DataTransferModule } from './modules/data-transfer/data-transfer.module';
import { EngageModule } from './modules/engage/engage.module';
import { AssessmentsModule } from './modules/assessments/assessments.module';
import { AuthModule } from './modules/auth/auth.module';
import { BlogsModule } from './modules/blogs/blogs.module';
import { ExamsModule } from './modules/exams/exams.module';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module';
import { FeedModule } from './modules/feed/feed.module';
import { LeadsModule } from './modules/leads/leads.module';
import { LiveClassesModule } from './modules/live-classes/live-classes.module';
import { GrowthModule } from './modules/growth/growth.module';
import { HealthController } from './modules/health/health.controller';
import { HomeModule } from './modules/home/home.module';
import { LeaderboardsModule } from './modules/leaderboards/leaderboards.module';
import { LeaguesModule } from './modules/leagues/leagues.module';
import { BattlesModule } from './modules/battles/battles.module';
import { ReferralsModule } from './modules/referrals/referrals.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { GkModule } from './modules/gk/gk.module';
import { MockTestsModule } from './modules/mock-tests/mock-tests.module';
import { ProgressModule } from './modules/progress/progress.module';
import { QuestionsModule } from './modules/questions/questions.module';
import { WrittenModule } from './modules/written/written.module';
import { QuizzesModule } from './modules/quizzes/quizzes.module';
import { AcademicModule } from './modules/academic/academic.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { FeesModule } from './modules/fees/fees.module';
import { InstituteExamsModule } from './modules/institute-exams/institute-exams.module';
import { LmsModule } from './modules/lms/lms.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { FamilyModule } from './modules/family/family.module';
import { PartnerModule } from './modules/partner/partner.module';
import { GardenModule } from './modules/garden/garden.module';
import { DiaryModule } from './modules/diary/diary.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { DailyLoopModule } from './modules/daily-loop/daily-loop.module';
import { PeopleModule } from './modules/people/people.module';
import { PlannerModule } from './modules/planner/planner.module';
import { LookupsModule } from './modules/lookups/lookups.module';
import { DictionaryModule } from './modules/dictionary/dictionary.module';
import { RevisionModule } from './modules/revision/revision.module';
import { ExamNoticesModule } from './modules/exam-notices/exam-notices.module';
import { QueueModule } from './modules/queue/queue.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SearchModule } from './modules/search/search.module';
import { StorageModule } from './modules/storage/storage.module';
import { StudyMaterialsModule } from './modules/study-materials/study-materials.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { TimetableModule } from './modules/timetable/timetable.module';
import { UsersModule } from './modules/users/users.module';
import { WaitlistModule } from './modules/waitlist/waitlist.module';
import { MaintenanceGuard } from './modules/system/maintenance.guard';
import { SystemModule } from './modules/system/system.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({ pinoHttp: loggerOptions() }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redisUrl = config.get<string>('REDIS_URL');
        // Shared counters across API instances; falls back to per-instance memory if Redis fails.
        const useRedis =
          !!redisUrl && config.get<string>('THROTTLE_STORAGE') !== 'memory';
        return {
          throttlers: [
            {
              ttl: Number(config.get('THROTTLE_TTL_MS') ?? 60000),
              limit: Number(config.get('THROTTLE_LIMIT') ?? 120),
            },
          ],
          ...(useRedis
            ? { storage: RedisThrottlerStorage.fromUrl(redisUrl) }
            : {}),
        };
      },
    }),
    PrismaModule,
    QueueModule,
    AuditModule,
    ContentAdminModule,
    DataTransferModule,
    EngageModule,
    AssessmentsModule,
    AuthModule,
    UsersModule,
    HomeModule,
    ExamsModule,
    QuestionsModule,
    WrittenModule,
    OrganizationsModule,
    AcademicModule,
    FamilyModule,
    PartnerModule,
    GardenModule,
    DiaryModule,
    PrivacyModule,
    DailyLoopModule,
    PeopleModule,
    StorageModule,
    LmsModule,
    InstituteExamsModule,
    AttendanceModule,
    PaymentsModule,
    LiveClassesModule,
    FeesModule,
    NotificationsModule,
    ReportsModule,
    TimetableModule,
    QuizzesModule,
    MockTestsModule,
    BlogsModule,
    StudyMaterialsModule,
    SearchModule,
    PlannerModule,
    ExamNoticesModule,
    RevisionModule,
    DictionaryModule,
    LookupsModule,
    ProgressModule,
    SubscriptionsModule,
    LeaderboardsModule,
    LeaguesModule,
    BattlesModule,
    ReferralsModule,
    CertificatesModule,
    GkModule,
    FeatureFlagsModule,
    GrowthModule,
    FeedModule,
    LeadsModule,
    WaitlistModule,
    AdminModule,
    SystemModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: MaintenanceGuard },
  ],
})
export class AppModule {}

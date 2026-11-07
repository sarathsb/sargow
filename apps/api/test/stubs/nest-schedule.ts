/** Stand-in for @nestjs/schedule, whose ESM build Jest can't load. */
export const ScheduleModule = {
  forRoot: () => ({ module: class ScheduleStubModule {} }),
};
export const Cron = (): MethodDecorator => () => undefined;
export const CronExpression = new Proxy(
  {},
  { get: () => '* * * * *' },
) as Record<string, string>;

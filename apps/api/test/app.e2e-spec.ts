import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.module';

describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.QUEUE_ENABLED = 'false';
    process.env.REMINDERS_CRON_ENABLED = 'false';
    process.env.JWT_ACCESS_SECRET ??=
      'e2e-access-secret-at-least-32-characters';
    process.env.JWT_REFRESH_SECRET ??=
      'e2e-refresh-secret-at-least-32-characters';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health is public and uses the response envelope', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: 'ok' },
    });
  });

  it('rejects a protected route without a token', () => {
    return request(app.getHttpServer()).get('/users/me').expect(401);
  });
});

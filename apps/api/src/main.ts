import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  assertSafeRuntimeConfig,
  isProductionNode,
} from './config/production-config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  // CSV imports arrive as JSON rows; the default 100 KB is too small for notes.
  app.useBodyParser('json', { limit: '5mb' });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  assertSafeRuntimeConfig(config);

  // Behind a load balancer (Render, Cloudflare), set TRUST_PROXY to the number of proxy hops so
  // req.ip is the visitor's address. Otherwise per-IP throttles (e.g. the public waitlist) count
  // every visitor as one client. Leave unset when the API is reached directly.
  const trustProxy = Number(config.get<string>('TRUST_PROXY') ?? 0);
  if (Number.isInteger(trustProxy) && trustProxy > 0)
    app.set('trust proxy', trustProxy);

  const prefix = config.get<string>('API_PREFIX', 'api/v1');
  app.setGlobalPrefix(prefix);
  app.use(helmet());
  app.enableCors({
    origin: (config.get<string>('CORS_ORIGINS') ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerEnabled =
    config.get<string>('SWAGGER_ENABLED') === 'true' ||
    !isProductionNode(config);
  if (swaggerEnabled) {
    const swagger = new DocumentBuilder()
      .setTitle('Sargow API')
      .setDescription('EdTech platform API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'docs',
      app,
      SwaggerModule.createDocument(app, swagger),
    );
  }

  const port = Number(config.get('PORT', 3000));
  await app.listen(port);

  console.log(`API listening on http://localhost:${port}/${prefix}`);
  if (swaggerEnabled) {
    console.log(`Swagger docs at http://localhost:${port}/docs`);
  }
}

void bootstrap();

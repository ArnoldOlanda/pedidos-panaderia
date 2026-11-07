import 'reflect-metadata';
import { Controller, Get, Module, Post } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { AuthRateLimit, AUTH_RATE_LIMIT_MAX } from './auth-rate-limit';

/**
 * The brute force protection is a wiring question: the strict limit has to
 * reach the credential routes and only those. It is pinned here with a
 * miniature application, because the real one cannot be booted without a
 * database.
 */

@Controller('probe')
class ProbeController {
  @Post('login')
  @AuthRateLimit()
  login(): { ok: boolean } {
    return { ok: true };
  }

  @Get('catalog')
  catalog(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 60 },
    ]),
  ],
  controllers: [ProbeController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class ProbeModule {}

async function boot() {
  const app = await NestFactory.create(ProbeModule, { logger: false });
  await app.init();
  return app;
}

describe('AuthRateLimit', () => {
  const originalMax = process.env.AUTH_RATE_LIMIT_MAX;
  const originalTtl = process.env.AUTH_RATE_LIMIT_TTL_MS;

  afterEach(() => {
    if (originalMax === undefined) delete process.env.AUTH_RATE_LIMIT_MAX;
    else process.env.AUTH_RATE_LIMIT_MAX = originalMax;
    if (originalTtl === undefined) delete process.env.AUTH_RATE_LIMIT_TTL_MS;
    else process.env.AUTH_RATE_LIMIT_TTL_MS = originalTtl;
  });

  it('blocks the attempt after the limit on a credential route', async () => {
    const app = await boot();
    try {
      for (let attempt = 0; attempt < AUTH_RATE_LIMIT_MAX; attempt++) {
        await request(app.getHttpServer())
          .post('/probe/login')
          .expect(201);
      }
      await request(app.getHttpServer()).post('/probe/login').expect(429);
    } finally {
      await app.close();
    }
  });

  it('leaves the other routes with the global limit', async () => {
    const app = await boot();
    try {
      for (let attempt = 0; attempt < 8; attempt++) {
        await request(app.getHttpServer())
          .get('/probe/catalog')
          .expect(200);
      }
    } finally {
      await app.close();
    }
  });

  it('reads the limit from the environment on every request', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '2';
    const app = await boot();
    try {
      await request(app.getHttpServer()).post('/probe/login').expect(201);
      await request(app.getHttpServer()).post('/probe/login').expect(201);
      await request(app.getHttpServer()).post('/probe/login').expect(429);
    } finally {
      await app.close();
    }
  });
});

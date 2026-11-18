import 'reflect-metadata';
import {
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Module,
  UseGuards,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as request from 'supertest';
import { ROLES_KEY, Roles } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';
import type { JwtUser } from '../strategies/jwt.strategy';

/**
 * The role guard is a wiring question: the decorator says who may pass and
 * the guard says who does. It is pinned here with a miniature application,
 * because the real one cannot be booted without a database.
 *
 * The user of the request comes from a header, so the test does not need a
 * token, a database or the JWT strategy: what is under test is the
 * decorator + guard pair, not the authentication.
 */
@Injectable()
class HeaderAuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{
      headers: Record<string, string>;
      user?: JwtUser;
    }>();
    const role = req.headers['x-role'];
    if (role) {
      req.user = {
        id: 'user-1',
        role: role as JwtUser['role'],
        businessId: 'business-1',
        sid: 'session-1',
        tv: 1,
        emailVerified: true,
      };
    }
    return true;
  }
}

@Controller('probe')
class ProbeController {
  @Get('owner')
  @UseGuards(HeaderAuthGuard, RolesGuard)
  @Roles('OWNER')
  ownerOnly(): { ok: boolean } {
    return { ok: true };
  }

  @Get('staff')
  @UseGuards(HeaderAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  anyStaff(): { ok: boolean } {
    return { ok: true };
  }

  @Get('open')
  @UseGuards(HeaderAuthGuard, RolesGuard)
  openToEveryRole(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({
  controllers: [ProbeController],
})
class ProbeModule {}

async function boot() {
  const app = await NestFactory.create(ProbeModule, { logger: false });
  await app.init();
  return app;
}

describe('RolesGuard', () => {
  let app: Awaited<ReturnType<typeof boot>>;

  beforeEach(async () => {
    app = await boot();
  });

  afterEach(async () => {
    await app.close();
  });

  it('serves an owner-only route to the owner', async () => {
    await request(app.getHttpServer())
      .get('/probe/owner')
      .set('x-role', 'OWNER')
      .expect(200);
  });

  it('refuses an owner-only route to an employee', async () => {
    await request(app.getHttpServer())
      .get('/probe/owner')
      .set('x-role', 'EMPLOYEE')
      .expect(403);
  });

  it('refuses an owner-only route to a buyer', async () => {
    await request(app.getHttpServer())
      .get('/probe/owner')
      .set('x-role', 'BUYER')
      .expect(403);
  });

  it('refuses an owner-only route to a request without a role', async () => {
    await request(app.getHttpServer()).get('/probe/owner').expect(403);
  });

  it('lets any of the listed roles through', async () => {
    await request(app.getHttpServer())
      .get('/probe/staff')
      .set('x-role', 'EMPLOYEE')
      .expect(200);
    await request(app.getHttpServer())
      .get('/probe/staff')
      .set('x-role', 'OWNER')
      .expect(200);
  });

  it('refuses a role that is not listed', async () => {
    await request(app.getHttpServer())
      .get('/probe/staff')
      .set('x-role', 'BUYER')
      .expect(403);
  });

  it('lets every role through a route without a role requirement', async () => {
    await request(app.getHttpServer())
      .get('/probe/open')
      .set('x-role', 'BUYER')
      .expect(200);
  });

  it('declares the required roles in the decorator metadata', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        ProbeController.prototype.ownerOnly,
      ),
    ).toEqual(['OWNER']);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        ProbeController.prototype.anyStaff,
      ),
    ).toEqual(['OWNER', 'EMPLOYEE']);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        ProbeController.prototype.openToEveryRole,
      ),
    ).toBeUndefined();
  });
});

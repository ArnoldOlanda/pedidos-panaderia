import { existsSync } from 'fs';
import { join } from 'path';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as cookieParser from 'cookie-parser';
import type { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

/**
 * The Content Security Policy of the application.
 *
 * The built SPA has no inline script and no inline style block (its only
 * script is an external module), so the scripts stay on 'self'. React and
 * Radix set inline style *attributes* at runtime, so the styles need
 * 'unsafe-inline'. The service worker, the API calls and the assets are all
 * same-origin, which is what 'connect-src' and the rest say.
 *
 * `useDefaults` is off on purpose: the default policy of helmet includes
 * `upgrade-insecure-requests`, which would turn http://localhost into
 * https and break the local development.
 */
const CONTENT_SECURITY_POLICY = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
  },
};

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const expressApp = app.getHttpAdapter().getInstance() as Express;

  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // The security headers. They are registered before the static middleware
  // (which only exists after `app.init()`), so every response carries them:
  // the SPA, its assets and the API alike.
  //
  // Strict-Transport-Security is only sent in production: its default would
  // pin http://localhost to https and break the local development.
  const isProd = config.get<string>('NODE_ENV') === 'production';
  app.use(
    helmet({
      contentSecurityPolicy: CONTENT_SECURITY_POLICY,
      strictTransportSecurity: isProd,
    }),
  );
  // The application runs behind a single reverse proxy (Railway). Without
  // this, every request looks like it comes from the proxy, and the rate
  // limiter would count the whole business as one address.
  expressApp.set('trust proxy', 1);
  app.enableCors({
    origin: config.getOrThrow<string>('WEB_ORIGIN'),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // SPA history-mode fallback. The static middleware in AppModule already
  // served the real files and let unmatched requests fall through; this
  // catch-all serves `public/index.html` for anything else that did not
  // route to a controller, so deep links like `/catalog/<id>` resolve to
  // the SPA rather than Nest's default 404.
  //
  // Implementing it on Express (not as a wildcard @Controller) sidesteps
  // the `setGlobalPrefix('api')` collision: a Nest @Get('*') would be
  // pre-prefixed into /api/*, but SPA routes own non-/api paths.
  //
  // Registration order is load-bearing. Express evaluates middleware in the
  // order it was added, and ServeStaticModule only registers its middleware
  // during `app.init()` -- which `app.listen()` triggers internally. Adding
  // this route before init put it ahead of the static handler, so *every*
  // request matched it and returned index.html: the JS bundle, the service
  // worker and the PWA icons all came back as HTML and the app never booted
  // in a browser. Calling `init()` explicitly makes the ordering explicit
  // rather than accidental; `listen()` skips the init it would otherwise do.
  //
  // The `existsSync` guard makes dev-without-an-SPA-build a clean 404
  // rather than a crash; in production the `prebuild` script guarantees
  // the file is present.
  await app.init();

  const spaIndex = join(process.cwd(), 'public', 'index.html');
  expressApp.get(/^(?!\/?api(\/|$)).*/, (req: Request, res: Response) => {
    if (!existsSync(spaIndex)) {
      res.status(404).send('Not Found');
      return;
    }
    res.sendFile(spaIndex);
  });

  const port = Number(config.get<string>('PORT') ?? 3000);
  await app.listen(port);
}

void bootstrap();

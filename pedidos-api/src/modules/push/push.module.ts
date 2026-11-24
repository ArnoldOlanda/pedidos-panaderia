import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { PushPresenceService } from './push-presence.service';
import { PushSubscription } from './push-subscription.entity';
import { PushSubscriptionsService } from './push-subscriptions.service';
import { WebpushService } from './webpush.service';
import { PushController } from './push.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PushSubscription]), AuthModule],
  controllers: [PushController],
  providers: [
    PushSubscriptionsService,
    // Which devices are looking at the panel: the notice of the business
    // skips them.
    PushPresenceService,
    WebpushService,
    // The gate of the routes that accept a session but do not demand one.
    OptionalJwtAuthGuard,
  ],
  exports: [WebpushService, PushPresenceService],
})
export class PushModule {}

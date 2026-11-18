import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../mail/mail.module';
import { Business } from '../businesses/business.entity';
import { User } from '../users/user.entity';
import { AuthAuditService } from './auth-audit.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthEvent } from './auth-event.entity';
import { EmailVerification } from './email-verification.entity';
import { VerificationService } from './email-verification.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Invitation } from './invitation.entity';
import { PasswordResetToken } from './password-reset-token.entity';
import { PasswordService } from './password.service';
import { Session } from './session.entity';
import { SessionService } from './session.service';
import { TwoFactorChallenge } from './two-factor-challenge.entity';
import { TwoFactorService } from './two-factor.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Session,
      PasswordResetToken,
      Invitation,
      AuthEvent,
      TwoFactorChallenge,
      EmailVerification,
      Business,
    ]),
    MailModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN') ?? '7d',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthAuditService,
    PasswordService,
    SessionService,
    TwoFactorService,
    VerificationService,
    JwtStrategy,
    RolesGuard,
    JwtAuthGuard,
  ],
  exports: [AuthService, PasswordService, SessionService, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}

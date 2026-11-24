import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { User } from './user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * The team of the business.
 *
 * The module brings the pieces the service needs: the repository of the
 * users, the hashing of the passwords, the revocation of the sessions, the
 * audit trail and the mailer. The auth module is imported for those, and
 * not for the login: the login does not know anything about the team.
 */
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule, MailModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}

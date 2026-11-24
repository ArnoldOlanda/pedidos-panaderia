import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { CreateUserDto } from './dto/create-user.dto';
import { SetUserPasswordDto } from './dto/set-user-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService, type UserView } from './users.service';

interface AuthedRequest extends Request {
  user: JwtUser;
}

/**
 * The team of the business.
 *
 * The four routes belong to the owner: managing the staff is what
 * `canManageStaff` means, and the employee does not see them.
 */
@Controller('users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  /**
   * The team of the business of the owner, ordered by name.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  list(@Req() req: AuthedRequest): Promise<UserView[]> {
    return this.service.list(req.user.businessId);
  }

  /**
   * Creates the account of a member of the team.
   *
   * The answer carries the password: it is the only moment in which it can
   * be read, because only its hash is stored.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(201)
  create(
    @Body() dto: CreateUserDto,
    @Req() req: AuthedRequest,
  ): Promise<{ user: UserView; password: string }> {
    return this.service.create(
      { id: req.user.id, businessId: req.user.businessId },
      dto,
    );
  }

  /**
   * Changes a member of the team: its name, its role, its contact or its
   * state. The password is not part of it.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(200)
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: AuthedRequest,
  ): Promise<UserView> {
    return this.service.update(
      { id: req.user.id, businessId: req.user.businessId },
      id,
      dto,
    );
  }

  /**
   * Sets the password of a member of the team.
   *
   * The owner writes it or lets the server generate one. The answer
   * carries the password: it is the only moment in which it can be read,
   * because only its hash is stored.
   */
  @Patch(':id/password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(200)
  setPassword(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetUserPasswordDto,
    @Req() req: AuthedRequest,
  ): Promise<{ password: string }> {
    return this.service.setPassword(
      { id: req.user.id, businessId: req.user.businessId },
      id,
      dto,
    );
  }

  /**
   * Sends new credentials to a member of the team.
   *
   * The password that was in use cannot be sent again, so a new one is
   * generated and mailed.
   */
  @Post(':id/send-credentials')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER')
  @HttpCode(202)
  sendCredentials(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: AuthedRequest,
  ): Promise<{ password: string }> {
    return this.service.sendCredentials(
      { id: req.user.id, businessId: req.user.businessId },
      id,
    );
  }
}

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthAuditService } from '../auth/auth-audit.service';
import { AUTH_EVENTS, isUniqueViolation } from '../auth/auth.service';
import { PASSWORD_MIN_LENGTH } from '../auth/dto/password.dto';
import { PasswordService } from '../auth/password.service';
import { SessionService } from '../auth/session.service';
import { MAILER, Mailer } from '../mail/mailer';
import { CreateUserDto } from './dto/create-user.dto';
import { SetUserPasswordDto } from './dto/set-user-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { generatePassword } from './password-generator';
import { User, type UserRole } from './user.entity';

/**
 * The user as the panel sees it.
 *
 * The list of fields is explicit on purpose: the row carries the password
 * hash, the secret of the second factor, the token version and the legacy
 * DNI, and none of them is something the client has to see.
 */
export interface UserView {
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

/**
 * The owner that is performing the action.
 *
 * The business comes from the session, not from the body: an account of
 * another business is never reachable from this panel.
 */
export interface StaffActor {
  id: string;
  businessId: string;
}

/** The answer when the email is already in use in the business. */
export const DUPLICATE_EMAIL_MESSAGE =
  'Ese correo ya está registrado en este negocio';

/** The answer when the owner tries to deactivate his own account. */
export const SELF_DEACTIVATION_MESSAGE =
  'No puedes desactivar tu propia cuenta';

/** The answer when the owner tries to take its own role away. */
export const SELF_ROLE_MESSAGE = 'No puedes cambiar tu propio rol';

/** The answer when the last owner of the business would be deactivated. */
export const LAST_OWNER_MESSAGE =
  'No puedes desactivar al último dueño activo del negocio';

/** The answer when the password written by the owner is too short. */
export const PASSWORD_POLICY_MESSAGE = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`;

/** The answer when the account does not exist in the business. */
export const USER_NOT_FOUND_MESSAGE = 'El usuario no existe';

/** The subject of the mail that carries the credentials. */
const CREDENTIALS_SUBJECT = 'Tu acceso a Pedidos Panadería';

/** Where the team enters the panel. */
const STAFF_LOGIN_PATH = '/admin/login';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * The public shape of a user row.
 */
export function toUserView(user: User): UserView {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? null,
    role: user.role,
    phone: user.phone ?? null,
    address: user.address ?? null,
    isActive: user.isActive,
    emailVerified: Boolean(user.emailVerifiedAt),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuthAuditService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /**
   * The team of the business of the owner, ordered by name.
   *
   * Only the staff is listed: the buyers of the business share its
   * `businessId` (the one of the default business), and the panel of the
   * team is not the place where the buyers of the shop are.
   */
  async list(businessId: string): Promise<UserView[]> {
    const rows = await this.users.find({
      where: { businessId, role: In(['OWNER', 'EMPLOYEE']) },
      order: { name: 'ASC' },
    });
    return rows.map(toUserView);
  }

  /**
   * Creates the account of a member of the team.
   *
   * The account is born of the business of the owner, active and with the
   * email confirmed: the owner knows the address and hands the
   * credentials over in person.
   *
   * The password is either the one the owner wrote or a generated one. It
   * travels in the answer of the request and, unless the owner says no, in
   * a mail: only its hash is stored.
   */
  async create(
    actor: StaffActor,
    dto: CreateUserDto,
  ): Promise<{ user: UserView; password: string }> {
    const email = normalizeEmail(dto.email);
    const password = dto.password ?? generatePassword();

    this.assertPasswordPolicy(password);

    const existing = await this.findByEmailInBusiness(actor.businessId, email);
    if (existing) {
      throw new ConflictException(DUPLICATE_EMAIL_MESSAGE);
    }

    const passwordHash = await this.passwords.hash(password);

    const user = this.users.create({
      name: dto.name,
      email,
      passwordHash,
      role: dto.role,
      businessId: actor.businessId,
      tokenVersion: 1,
      isActive: true,
      // The owner knows the address and delivers the credentials: the
      // account does not wait for a confirmation.
      emailVerifiedAt: new Date(),
      phone: dto.phone?.trim() || null,
      address: dto.address?.trim() || null,
    });

    let saved: User;
    try {
      saved = await this.users.save(user);
    } catch (err) {
      // The unique index is on `(businessId, lower(email))`: a row that
      // arrived between the check and the insert ends as a violation of the
      // index. That is a conflict the client understands, not a server
      // error.
      if (isUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_EMAIL_MESSAGE);
      }
      throw err;
    }

    if (dto.sendEmail !== false) {
      await this.sendCredentialsMail(saved, password);
    }

    await this.recordAudit({
      userId: actor.id,
      email,
      event: AUTH_EVENTS.USER_CREATED,
      metadata: { userId: saved.id, role: saved.role },
    });

    return { user: toUserView(saved), password };
  }

  /**
   * Changes a member of the team.
   *
   * The password is not part of it: the credentials are sent again with
   * their own route, which is the only way to change a password from the
   * panel.
   *
   * A deactivated account does not enter any more and its open sessions
   * end at once.
   */
  async update(
    actor: StaffActor,
    id: string,
    dto: UpdateUserDto,
  ): Promise<UserView> {
    const user = await this.findInBusiness(actor.businessId, id);
    const wasActive = user.isActive;
    const wasOwner = user.role === 'OWNER';

    if (dto.isActive === false) {
      if (actor.id === user.id) {
        throw new BadRequestException(SELF_DEACTIVATION_MESSAGE);
      }
      if (wasOwner && wasActive) {
        await this.assertAnotherActiveOwner(actor.businessId);
      }
    }

    if (
      dto.role !== undefined &&
      dto.role !== user.role &&
      actor.id === user.id
    ) {
      // The owner cannot take its own role away: with the permissions it
      // would be locked out of the panel it manages.
      throw new BadRequestException(SELF_ROLE_MESSAGE);
    }

    if (
      dto.role !== undefined &&
      dto.role !== user.role &&
      wasOwner &&
      user.isActive
    ) {
      // The business cannot lose its owner: a demotion is a deactivation
      // with another name.
      await this.assertAnotherActiveOwner(actor.businessId);
    }

    const patch: Partial<User> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.role !== undefined) patch.role = dto.role;
    // An empty text is stored as a null: the column says "no phone"
    // instead of carrying a string that says nothing.
    if (dto.phone !== undefined) patch.phone = dto.phone?.trim() || null;
    if (dto.address !== undefined) patch.address = dto.address?.trim() || null;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    const saved = await this.users.save(Object.assign(user, patch));

    if (dto.isActive === false) {
      // The account does not enter any more: the sessions it has open end
      // right away, not when their token expires.
      await this.sessions.revokeAllForUser(saved.id);
      await this.recordAudit({
        userId: actor.id,
        email: saved.email,
        event: AUTH_EVENTS.USER_DEACTIVATED,
        metadata: { userId: saved.id, role: saved.role },
      });
    } else if (dto.isActive === true && !wasActive) {
      await this.recordAudit({
        userId: actor.id,
        email: saved.email,
        event: AUTH_EVENTS.USER_REACTIVATED,
        metadata: { userId: saved.id, role: saved.role },
      });
    } else {
      await this.recordAudit({
        userId: actor.id,
        email: saved.email,
        event: AUTH_EVENTS.USER_UPDATED,
        metadata: { userId: saved.id, role: saved.role },
      });
    }

    return toUserView(saved);
  }

  /**
   * Sends new credentials to a member of the team.
   *
   * The password that was in use cannot be sent again: only its hash is
   * stored. So a new one is generated, the hash is replaced and the mail
   * carries the new one.
   */

  async sendCredentials(
    actor: StaffActor,
    id: string,
  ): Promise<{ password: string }> {
    const user = await this.findInBusiness(actor.businessId, id);

    if (!user.email) {
      throw new BadRequestException(
        'La cuenta no tiene un correo para enviar las credenciales',
      );
    }

    const password = generatePassword();
    const passwordHash = await this.passwords.hash(password);

    await this.users.update({ id: user.id }, { passwordHash });

    // The password that was in use stops working, so the sessions that were
    // opened with it end too: the same rule the reset by mail follows.
    await this.sessions.revokeAllForUser(user.id);

    await this.sendCredentialsMail(user, password);

    await this.recordAudit({
      userId: actor.id,
      email: user.email,
      event: AUTH_EVENTS.USER_CREDENTIALS_SENT,
      metadata: { userId: user.id, role: user.role },
    });

    return { password };
  }

  /**
   * Sets the password of a member of the team.
   *
   * The owner writes it, or the server generates one. The password that was
   * in use stops working and the sessions that were opened with it end: the
   * same rule that the change of one's own password follows.
   */
  async setPassword(
    actor: StaffActor,
    id: string,
    dto: SetUserPasswordDto,
  ): Promise<{ password: string }> {
    const user = await this.findInBusiness(actor.businessId, id);

    if (actor.id === user.id) {
      // The owner changes his own password with his own route: there, the
      // session that is making the change survives. Here it would not.
      throw new BadRequestException(
        'Cambia tu propia contraseña desde tu perfil, no desde el equipo',
      );
    }

    const password = dto.password ?? generatePassword();
    this.assertPasswordPolicy(password);

    const passwordHash = await this.passwords.hash(password);
    await this.users.update({ id: user.id }, { passwordHash });

    // The password that was in use stops working, so the sessions that were
    // opened with it end too.
    await this.sessions.revokeAllForUser(user.id);

    if (dto.sendEmail !== false) {
      await this.sendCredentialsMail(user, password);
    }

    await this.recordAudit({
      userId: actor.id,
      email: user.email,
      event: AUTH_EVENTS.USER_PASSWORD_CHANGED,
      metadata: { userId: user.id, role: user.role },
    });

    return { password };
  }

  /**
   * The password the owner wrote has to pass the policy of the
   * application.
   */
  private assertPasswordPolicy(password: string): void {
    if (password.length < PASSWORD_MIN_LENGTH) {
      throw new BadRequestException(PASSWORD_POLICY_MESSAGE);
    }
  }

  /**
   * The business keeps an active owner.
   *
   * Without one there would be nobody who could manage the team, the
   * catalog or the orders of the business.
   */
  private async assertAnotherActiveOwner(businessId: string): Promise<void> {
    const owners = await this.users.count({
      where: { businessId, role: 'OWNER', isActive: true },
    });
    if (owners <= 1) {
      throw new BadRequestException(LAST_OWNER_MESSAGE);
    }
  }

  /**
   * Looks a staff user of the business up.
   *
   * An account of another business, or a buyer of the shop, is not found:
   * the panel manages only the team, and the answer must not tell that the
   * id exists somewhere else.
   */
  private async findInBusiness(businessId: string, id: string): Promise<User> {
    const user = await this.users.findOne({
      where: { id, businessId, role: In(['OWNER', 'EMPLOYEE']) },
    });
    if (!user) {
      throw new NotFoundException(USER_NOT_FOUND_MESSAGE);
    }
    return user;
  }

  /**
   * Looks a user of the business up by its email.
   *
   * The comparison is `lower(email)`, the expression of the unique index of
   * the table: an equality on the column would not use the index, and a row
   * written in mixed case outside the application would not be found.
   */
  private async findByEmailInBusiness(
    businessId: string,
    email: string,
  ): Promise<User | null> {
    const row = await this.users
      .createQueryBuilder('user')
      .where('user.businessId = :businessId', { businessId })
      .andWhere('lower(user.email) = :email', { email })
      .getOne();
    return row ?? null;
  }

  /**
   * Writes the credentials in a mail.
   *
   * The mail is text, like the rest of the mail of the application: the
   * name, the address of the account, the password and the path to enter.
   *
   * A failure of the mail does not undo the account: the owner still has
   * the password in the answer of the request, and the failure is written
   * in the log.
   */
  private async sendCredentialsMail(
    user: User,
    password: string,
  ): Promise<void> {
    const email = user.email;
    if (!email) return;

    try {
      await this.mailer.send(
        email,
        CREDENTIALS_SUBJECT,
        `Hola ${user.name},\n\n` +
          `Tu acceso a Pedidos Panadería está listo.\n\n` +
          `Correo: ${email}\n` +
          `Contraseña: ${password}\n` +
          `Entra en ${STAFF_LOGIN_PATH}\n\n` +
          `Guarda la contraseña y cámbiala cuando entres.`,
      );
    } catch (err) {
      this.logger.error(
        `Could not deliver the credentials of ${email}: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Writes an event in the audit trail.
   *
   * The trail is a trail, not a gate: a failure to write it is logged and
   * swallowed, the same way the auth module does it.
   */
  private async recordAudit(event: {
    userId: string;
    email: string | null;
    event: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    try {
      await this.audit.record(event);
    } catch (err) {
      this.logger.error(
        `Could not write the auth audit event "${event.event}": ` +
          `${(err as Error).message}`,
      );
    }
  }
}

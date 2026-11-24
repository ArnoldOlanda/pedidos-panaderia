import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PASSWORD_MAX_LENGTH } from '../../auth/dto/password.dto';

/**
 * The roles the owner can give to a member of the team.
 *
 * The buyer is not one of them: the buyers register themselves in the
 * store, and the owner never creates a buyer from the panel.
 */
export const STAFF_ROLES = ['OWNER', 'EMPLOYEE'] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * The creation of a member of the team.
 *
 * The password is optional: when the owner does not write one, the server
 * generates a strong one. The policy of the length is checked by the
 * service, not here: it is a rule of the business, not of the shape of the
 * request.
 */
export class CreateUserDto {
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  @MaxLength(120, { message: 'El nombre es demasiado largo' })
  name!: string;

  @IsEmail({}, { message: 'El correo no es válido' })
  email!: string;

  @IsIn(STAFF_ROLES, { message: 'El rol debe ser OWNER o EMPLOYEE' })
  role!: StaffRole;

  @IsOptional()
  @IsString({ message: 'El teléfono no es válido' })
  @MaxLength(32, { message: 'El teléfono es demasiado largo' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'La dirección no es válida' })
  @MaxLength(255, { message: 'La dirección es demasiado larga' })
  address?: string;

  /**
   * The password written by the owner.
   *
   * When it is missing, the server generates one. It is never read back:
   * only its hash is stored.
   */
  @IsOptional()
  @IsString({ message: 'La contraseña no es válida' })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`,
  })
  password?: string;

  /**
   * Whether the credentials are sent by mail.
   *
   * It defaults to yes: the owner sees the password once in the answer of
   * the creation, and the mail is the other way to deliver it.
   */
  @IsOptional()
  @IsBoolean({
    message: 'La opción de enviar el correo debe ser verdadera o falsa',
  })
  sendEmail?: boolean;
}

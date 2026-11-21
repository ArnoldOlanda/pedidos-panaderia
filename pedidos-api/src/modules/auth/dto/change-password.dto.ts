import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password.dto';

/**
 * The new password of the account that is signed in.
 *
 * The current password is **not** asked for: the owner changes it from the
 * panel, where the session is already open, and asking for it would mean
 * that the owner has to remember the password they are trying to replace.
 *
 * The password still has to pass the policy of the application, and it
 * cannot be the one that is already in use.
 */
export class ChangePasswordDto {
  @IsString({ message: 'La contraseña no es válida' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`,
  })
  newPassword!: string;
}

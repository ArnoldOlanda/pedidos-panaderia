import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../auth/dto/password.dto';

/**
 * The new password of a member of the team.
 *
 * The owner writes it, or leaves it empty and lets the server generate
 * one. Either way it has to pass the policy of the application.
 */
export class SetUserPasswordDto {
  /**
   * The password the owner wants the member of the team to use.
   *
   * When it is missing, the server generates a strong one: the owner
   * writes it when he wants to hand over a password he chose.
   */
  @IsOptional()
  @IsString({ message: 'La contraseña no es válida' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`,
  })
  password?: string;

  /**
   * Whether the new credentials are sent by mail.
   *
   * It defaults to yes: the owner also sees the password in the answer of
   * the request, and the mail is the other way to deliver it.
   */
  @IsOptional()
  @IsBoolean({
    message: 'La opción de enviar el correo debe ser verdadera o falsa',
  })
  sendEmail?: boolean;
}

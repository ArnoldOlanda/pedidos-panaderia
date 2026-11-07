import { IsString, MaxLength, MinLength } from 'class-validator';

/**
 * The password policy of the application: long enough to be worth guessing,
 * short enough to be memorable.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 200;

export class PasswordDto {
  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`,
  })
  password!: string;
}

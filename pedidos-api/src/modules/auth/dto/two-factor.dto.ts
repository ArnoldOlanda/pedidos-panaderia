import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/**
 * The code of the authenticator app: six digits, and nothing else.
 *
 * The verification itself tolerates a code copied with spaces or dashes, but
 * the endpoint does not: a request that carries something else is a
 * mistake, and saying so is more useful than a generic failure.
 */
export class TwoFactorCodeDto {
  @IsString({ message: 'El código es obligatorio' })
  @Matches(/^[0-9]{6}$/, { message: 'El código son 6 dígitos' })
  code!: string;
}

/**
 * The password of the account.
 *
 * The routes that change the second factor ask for it: a session alone is
 * not enough, or somebody who takes over a session would be able to leave
 * the second factor aside or to attach a secret of their own.
 */
export class TwoFactorPasswordDto {
  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(1, { message: 'La contraseña es obligatoria' })
  @MaxLength(200, { message: 'La contraseña es demasiado larga' })
  password!: string;
}

/**
 * The code that confirms the enrollment of the authenticator app, and the
 * password of the account.
 *
 * The password is required to activate the second factor, the same way it
 * is required to turn it off: with a stolen session alone, somebody could
 * enroll a secret of their own and leave the victim with a second factor
 * they cannot use.
 */
export class EnableTwoFactorDto extends TwoFactorCodeDto {
  // The validators of the password are repeated instead of inherited: the
  // class needs the code and the password, and a class can only extend
  // one other.
  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(1, { message: 'La contraseña es obligatoria' })
  @MaxLength(200, { message: 'La contraseña es demasiado larga' })
  password!: string;
}

/** The code that confirms the identity in the two-step login. */
export class VerifyTwoFactorDto extends TwoFactorCodeDto {
  @IsString({ message: 'El token es obligatorio' })
  @MinLength(20, { message: 'El token no es válido' })
  @MaxLength(200, { message: 'El token no es válido' })
  challengeToken!: string;
}

/** The password that turns the second factor off. */
export class DisableTwoFactorDto extends TwoFactorPasswordDto {}

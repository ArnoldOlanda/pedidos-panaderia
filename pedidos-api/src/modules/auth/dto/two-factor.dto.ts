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

/** The code that confirms the enrollment of the authenticator app. */
export class EnableTwoFactorDto extends TwoFactorCodeDto {}

/** The code that confirms the identity in the two-step login. */
export class VerifyTwoFactorDto extends TwoFactorCodeDto {
  @IsString({ message: 'El token es obligatorio' })
  @MinLength(20, { message: 'El token no es válido' })
  @MaxLength(200, { message: 'El token no es válido' })
  challengeToken!: string;
}

/**
 * The password that turns the second factor off.
 *
 * A session alone is not enough: somebody who takes over a session would
 * be able to leave the second factor aside.
 */
export class DisableTwoFactorDto {
  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(1, { message: 'La contraseña es obligatoria' })
  @MaxLength(200, { message: 'La contraseña es demasiado larga' })
  password!: string;
}

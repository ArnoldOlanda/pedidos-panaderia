import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * The confirmation of the email of the account.
 *
 * The token is the one of the link that arrived by mail: it is only the
 * digest of it that is stored, so the raw token never touches the database.
 */
export class VerifyEmailDto {
  @IsString({ message: 'El token es obligatorio' })
  @IsNotEmpty({ message: 'El token es obligatorio' })
  @MaxLength(256, { message: 'El token no es válido' })
  token!: string;
}

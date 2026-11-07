import { IsString, MaxLength, MinLength } from 'class-validator';
import { PasswordDto } from './password.dto';

export class ResetPasswordDto extends PasswordDto {
  @IsString({ message: 'El token es obligatorio' })
  @MinLength(20, { message: 'El token no es válido' })
  @MaxLength(200, { message: 'El token no es válido' })
  token!: string;
}

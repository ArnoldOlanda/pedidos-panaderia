import { IsString, MaxLength, MinLength } from 'class-validator';
import { PasswordDto } from './password.dto';

export class AcceptInvitationDto extends PasswordDto {
  @IsString({ message: 'El token es obligatorio' })
  @MinLength(20, { message: 'El token no es válido' })
  @MaxLength(200, { message: 'El token no es válido' })
  token!: string;

  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  @MaxLength(120, { message: 'El nombre es demasiado largo' })
  name!: string;
}

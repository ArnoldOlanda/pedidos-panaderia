import { IsEmail, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'El correo no es válido' })
  email!: string;

  @IsString({ message: 'La contraseña es obligatoria' })
  @MaxLength(200, { message: 'La contraseña es demasiado larga' })
  password!: string;
}

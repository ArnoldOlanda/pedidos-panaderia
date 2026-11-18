import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password.dto';

/**
 * The registration of a buyer.
 *
 * The account keeps what identifies it: the name and the email. The phone
 * and the address are the contact data of the day: they travel in the order
 * (the snapshot of the order is what the business sees), not in the account,
 * because the user table has no column for them and the buyer may want to
 * deliver somewhere else the next time.
 */
export class RegisterDto {
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(120, { message: 'El nombre es demasiado largo' })
  name!: string;

  @IsEmail({}, { message: 'El correo no es válido' })
  email!: string;

  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`,
  })
  password!: string;

  @IsString({ message: 'El teléfono es obligatorio' })
  @MinLength(6, { message: 'El teléfono es demasiado corto' })
  @MaxLength(255, { message: 'El teléfono es demasiado largo' })
  phone!: string;

  @IsString({ message: 'La dirección es obligatoria' })
  @MinLength(4, { message: 'La dirección es demasiado corta' })
  @MaxLength(255, { message: 'La dirección es demasiado larga' })
  address!: string;
}

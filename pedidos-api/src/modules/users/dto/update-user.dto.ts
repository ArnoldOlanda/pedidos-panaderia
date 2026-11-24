import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from './create-user.dto';

/**
 * The change of a member of the team.
 *
 * Every field is optional: a request that sends none of them has nothing
 * to change. The password is not part of it: the credentials are sent again
 * with its own route, which is the only way to change a password from the
 * panel.
 */
export class UpdateUserDto {
  @IsOptional()
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  @MaxLength(120, { message: 'El nombre es demasiado largo' })
  name?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, { message: 'El rol debe ser OWNER o EMPLOYEE' })
  role?: StaffRole;

  /**
   * The phone of the member of the team.
   *
   * `null` takes it away: an empty string is stored as a null, so the
   * column never carries a text that says nothing.
   */
  @IsOptional()
  @IsString({ message: 'El teléfono no es válido' })
  @MaxLength(32, { message: 'El teléfono es demasiado largo' })
  phone?: string | null;

  @IsOptional()
  @IsString({ message: 'La dirección no es válida' })
  @MaxLength(255, { message: 'La dirección es demasiado larga' })
  address?: string | null;

  /**
   * Whether the account can enter.
   *
   * A deactivated account keeps its history: it is not deleted, it simply
   * does not log in any more.
   */
  @IsOptional()
  @IsBoolean({
    message: 'El estado de la cuenta debe ser verdadero o falso',
  })
  isActive?: boolean;
}

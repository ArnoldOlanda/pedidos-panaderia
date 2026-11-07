import { IsEmail, IsIn } from 'class-validator';

export const INVITABLE_ROLES = ['OWNER', 'EMPLOYEE'] as const;

export class CreateInvitationDto {
  @IsEmail({}, { message: 'El correo no es válido' })
  email!: string;

  @IsIn(INVITABLE_ROLES, {
    message: 'El rol debe ser OWNER o EMPLOYEE',
  })
  role!: (typeof INVITABLE_ROLES)[number];
}

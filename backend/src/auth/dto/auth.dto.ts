import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/*
 * Request bodies for /api/auth. Unknown fields are rejected (see ValidationPipe in main.ts).
 * Emails are trimmed and lowercased before they are checked.
 */

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Password rule used everywhere a new password is chosen. */
function StrongPassword(): PropertyDecorator {
  return (target, key) => {
    IsString()(target, key);
    MinLength(8, { message: 'Password must be at least 8 characters.' })(target, key);
    MaxLength(128)(target, key);
    Matches(/[A-Za-z]/, { message: 'Password must contain a letter.' })(target, key);
    Matches(/\d/, { message: 'Password must contain a number.' })(target, key);
  };
}

/** First-time setup: creates the shop owner. Only works while there are no users. */
export class RegisterOwnerDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  firstName: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  lastName: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  businessName: string;

  @Transform(trim)
  @IsString()
  @Matches(/^[0-9+()\-\s]{7,20}$/, { message: 'Enter a valid phone number.' })
  phone: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @StrongPassword()
  password: string;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsBoolean()
  rememberDevice?: boolean;
}

/** Second sign-in step for accounts with MFA. Send `code` or `recoveryCode`. */
export class MfaLoginDto {
  @IsString()
  @IsNotEmpty()
  mfaToken: string;

  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from your authenticator app.' })
  code?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  recoveryCode?: string;
}

export class EmailDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;
}

export class TokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;
}

export class ResetPasswordDto extends TokenDto {
  @StrongPassword()
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;

  @StrongPassword()
  newPassword: string;
}

export class MfaCodeDto {
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from your authenticator app.' })
  code: string;
}

export class DisableMfaDto extends MfaCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}
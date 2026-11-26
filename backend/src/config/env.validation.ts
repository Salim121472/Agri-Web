import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

/**
 * Every setting the API reads from .env.
 * The app refuses to start if one is missing or wrong, so mistakes show up at once.
 */
class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  /** The Next.js app. Only this origin may call the API with cookies. */
  @IsUrl({ require_tld: false })
  FRONTEND_URL: string;

  @IsString()
  DATABASE_URL: string;

  /** Long random string used to sign access tokens. */
  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET: string;

  /** Base64 of 32 random bytes. Encrypts MFA secrets in the database. */
  @IsString()
  @MinLength(40)
  MFA_ENCRYPTION_KEY: string;

  /** Name shown in authenticator apps and emails. */
  @IsOptional()
  @IsString()
  APP_NAME: string = 'Agribusiness';

  /** Number of proxies in front of the API (for the real client IP). 0 when none. */
  @IsInt()
  @Min(0)
  TRUST_PROXY: number = 0;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });

  if (errors.length > 0) {
    const messages = errors.map((error) => Object.values(error.constraints ?? {}).join(', '));
    throw new Error(`Invalid .env settings:\n- ${messages.join('\n- ')}`);
  }

  return validated;
}
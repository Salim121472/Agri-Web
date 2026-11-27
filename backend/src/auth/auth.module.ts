import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { SessionsService } from './sessions.service';

/**
 * Module 1 — Authentication & Security. JwtModule is registered globally in AppModule.
 * AuthService (invitation tokens) and SessionsService (ending sessions) are used by UsersModule.
 */
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, MfaService],
  exports: [AuthService, SessionsService],
})
export class AuthModule {}
import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { SessionsService } from './sessions.service';

/** Module 1 — Authentication & Security. JwtModule is registered globally in AppModule. */
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, MfaService],
  exports: [SessionsService],
})
export class AuthModule {}
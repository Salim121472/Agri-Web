import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';

import type { AuthUser, RequestMeta } from '../common/auth-user';
import { AllowWithoutMfa, CurrentUser, Public, ReqMeta, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityEventsService } from '../security-events/security-events.service';
import { AUTH, EMAIL_THROTTLE, STRICT_THROTTLE } from './auth.constants';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  DisableMfaDto,
  EmailDto,
  LoginDto,
  MfaCodeDto,
  MfaLoginDto,
  RegisterOwnerDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/auth.dto';
import { MfaService } from './mfa.service';
import { SessionsService, type IssuedSession } from './sessions.service';

/**
 * Module 1 — Authentication & Security. All routes start with /api/auth.
 * Routes marked @Public() work without signing in; every other route needs
 * "Authorization: Bearer <accessToken>".
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly mfa: MfaService,
    private readonly prisma: PrismaService,
    private readonly events: SecurityEventsService,
    private readonly config: ConfigService,
  ) {}

  // ─── First-time setup ────────────────────────────────────────────────────

  /** Tells the sign-up page whether the shop still needs its owner account. */
  @Public()
  @Get('setup-status')
  async setupStatus() {
    return { ownerExists: (await this.prisma.user.count({ where: { role: 'OWNER' } })) > 0 };
  }

  @Public()
  @Throttle(STRICT_THROTTLE)
  @Post('register-owner')
  registerOwner(@Body() dto: RegisterOwnerDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.registerOwner(dto, meta);
  }

  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('verify-email')
  verifyEmail(@Body() dto: TokenDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.verifyEmail(dto.token, meta);
  }

  @Public()
  @Throttle(EMAIL_THROTTLE)
  @HttpCode(200)
  @Post('resend-verification')
  resendVerification(@Body() dto: EmailDto) {
    return this.auth.resendVerification(dto.email);
  }

  // ─── Sign in / refresh / sign out ────────────────────────────────────────

  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto, meta);
    if (result.mfaRequired) return { mfaRequired: true, mfaToken: result.mfaToken };

    this.setRefreshCookie(res, result.issued);
    return { mfaRequired: false, ...this.auth.toClientSession(result.user, result.issued) };
  }

  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('login/mfa')
  async loginWithMfa(@Body() dto: MfaLoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    const { user, issued } = await this.auth.loginWithMfa(dto, meta);
    this.setRefreshCookie(res, issued);
    return this.auth.toClientSession(user, issued);
  }

  /** Called by the frontend when the access token expires (and when the app first loads). */
  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    try {
      const issued = await this.sessions.refresh(req.cookies?.[AUTH.refreshCookie], meta);
      this.setRefreshCookie(res, issued);
      const user = await this.prisma.user.findUniqueOrThrow({ where: { id: issued.session.userId } });
      return this.auth.toClientSession(user, issued);
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(@Req() req: Request, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    const session = await this.sessions.revokeByCookie(req.cookies?.[AUTH.refreshCookie]);
    if (session) await this.events.log({ type: 'LOGOUT', userId: session.userId, meta });
    this.clearRefreshCookie(res);
    return { message: 'Signed out.' };
  }

  // ─── Passwords ───────────────────────────────────────────────────────────

  @Public()
  @Throttle(EMAIL_THROTTLE)
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(@Body() dto: EmailDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.forgotPassword(dto.email, meta);
  }

  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.resetPassword(dto, meta);
  }

  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.changePassword(user, dto, meta);
  }

  // ─── Current user and sessions ───────────────────────────────────────────

  @AllowWithoutMfa()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.sessions.listActive(user.id, user.sessionId);
  }

  @HttpCode(200)
  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    await this.sessions.revokeOwn(user.id, id);
    await this.events.log({ type: 'SESSION_REVOKED', userId: user.id, meta, details: { sessionId: id } });
    return { message: 'That device was signed out.' };
  }

  @HttpCode(200)
  @Post('sessions/revoke-others')
  async revokeOtherSessions(@CurrentUser() user: AuthUser, @ReqMeta() meta: RequestMeta) {
    const ended = await this.sessions.revokeAll(user.id, 'Signed out from other devices', user.sessionId);
    await this.events.log({ type: 'ALL_SESSIONS_REVOKED', userId: user.id, meta, details: { by: user.id, sessionsEnded: ended, keptCurrent: true } });
    return { message: `Signed out on ${ended} other device(s).`, sessionsEnded: ended };
  }

  /** Owner only: sign a staff member out everywhere (forced logout). */
  @Roles('OWNER')
  @HttpCode(200)
  @Post('users/:userId/force-logout')
  forceLogout(
    @CurrentUser() owner: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.auth.forceLogout(owner, userId, meta);
  }

  // ─── MFA ─────────────────────────────────────────────────────────────────

  @AllowWithoutMfa()
  @HttpCode(200)
  @Post('mfa/setup')
  startMfaSetup(@CurrentUser() user: AuthUser) {
    return this.mfa.startSetup(user);
  }

  @AllowWithoutMfa()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('mfa/enable')
  enableMfa(@CurrentUser() user: AuthUser, @Body() dto: MfaCodeDto, @ReqMeta() meta: RequestMeta) {
    return this.mfa.enable(user, dto.code, meta);
  }

  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('mfa/disable')
  async disableMfa(@CurrentUser() user: AuthUser, @Body() dto: DisableMfaDto, @ReqMeta() meta: RequestMeta) {
    await this.mfa.disable(user, dto.password, dto.code, meta);
    return { message: 'MFA turned off.' };
  }

  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('mfa/recovery-codes')
  regenerateRecoveryCodes(@CurrentUser() user: AuthUser, @Body() dto: MfaCodeDto, @ReqMeta() meta: RequestMeta) {
    return this.mfa.regenerateRecoveryCodes(user, dto.code, meta);
  }

  // ─── Refresh cookie ──────────────────────────────────────────────────────

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: AUTH.refreshCookiePath,
    };
  }

  /** "Remember this device" keeps the cookie after the browser closes; otherwise it is a browser-session cookie. */
  private setRefreshCookie(res: Response, issued: IssuedSession) {
    if (!issued.refreshToken) return;
    res.cookie(AUTH.refreshCookie, issued.refreshToken, {
      ...this.cookieOptions(),
      ...(issued.session.rememberDevice ? { expires: issued.session.expiresAt } : {}),
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(AUTH.refreshCookie, this.cookieOptions());
  }
}
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
  Optional,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { clearGuestSession, sessionCookieOptions } from './guest-session.js';
import type { Request, Response } from 'express';
import { EmailVerificationService } from './email-verification.service.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { normalizeEmail } from '../shared/security-utils.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { JwtCookieGuard } from './jwt-cookie.guard.js';
import type { UserEntity } from '../users/user.entity.js';

/** Durée de vie du cookie : 8 heures */
const COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const COOKIE_NAME = 'smartcafe_token';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly verification: EmailVerificationService, @Optional() private readonly db?:DataSource) {}

  private async clearGuest(req:Request,res:Response){if(this.db)await clearGuestSession(this.db,req,res);}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await checkSharedGuestAttempts('register', req.ip ?? 'unknown', 10);
    const user = await this.authService.registerClient(dto);
    if (this.verification.required) {
      try { await this.verification.request(user); } catch { /* L'utilisateur peut renvoyer le code depuis l'écran de vérification. */ }
      return {verificationRequired: true as const};
    }
    await this.clearGuest(req,res);
    await this.authService.revoke(req.cookies?.[COOKIE_NAME]);
    const token = this.authService.createToken(user);
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: COOKIE_MAX_AGE_MS,
      secure: process.env.NODE_ENV === 'production',
    });
    return { id: user.id, role: user.role, email: user.email, name: user.name };
  }

  /**
   * POST /api/auth/login
   * - Valide les identifiants
   * - Place le JWT dans un cookie HttpOnly, SameSite=Lax
   * - Ne retourne jamais le token dans le corps de la réponse
   *
   * Protection CSRF : SameSite=Lax interdit l'envoi du cookie lors
   * de requêtes POST cross-site (ex : formulaire sur evil.com).
   * CORS credentials:true limite les origines autorisées à CORS_ORIGIN.
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await checkSharedGuestAttempts('login-ip', req.ip ?? 'unknown', 60);
    await checkSharedGuestAttempts('login-email', normalizeEmail(dto.email), 20);
    const user = await this.authService.validateCredentials(dto.email, dto.password);
    await this.verification.assertVerified(user);
    await this.clearGuest(req,res);
    await this.authService.revoke(req.cookies?.[COOKIE_NAME]);
    const token = this.authService.createToken(user);

    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: COOKIE_MAX_AGE_MS,
      // En production (HTTPS), ajouter secure: true
      secure: process.env.NODE_ENV === 'production',
    });

    // Réponse sans token — le cookie est la seule forme de session
    return { id: user.id, role: user.role, email: user.email, name: user.name };
  }

  /**
   * POST /api/auth/logout
   * Efface le cookie côté serveur.
   */
  @Post('email/request')
  @HttpCode(HttpStatus.OK)
  async requestEmail(@Body() dto: LoginDto, @Req() req: Request) {
    await checkSharedGuestAttempts('email-request', req.ip ?? 'unknown', 30);
    await checkSharedGuestAttempts('email-account', normalizeEmail(dto.email), 10);
    return this.verification.request(await this.authService.validateCredentials(dto.email, dto.password));
  }

  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() dto: VerifyEmailDto, @Req() req: Request) {
    await checkSharedGuestAttempts('email-verify', req.ip ?? 'unknown', 40);
    await checkSharedGuestAttempts('email-verify-account', normalizeEmail(dto.email), 20);
    return this.verification.verify(await this.authService.validateCredentials(dto.email, dto.password), dto.code);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Res({ passthrough: true }) res: Response,@Req() req:Request) {
    await this.clearGuest(req,res);
    await this.authService.revoke(req.cookies?.[COOKIE_NAME]);
    res.clearCookie(COOKIE_NAME, sessionCookieOptions());
    return { ok: true };
  }

  /**
   * GET /api/auth/me
   * Renvoie le profil de l'utilisateur authentifié.
   * Utilisé par le frontend pour restaurer la session au rechargement.
   */
  @UseGuards(JwtCookieGuard)
  @Get('me')
  getMe(@Req() req: Request) {
    const user = (req as any).user as UserEntity;
    return { id: user.id, email: user.email, name: user.name, role: user.role };
  }
}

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
} from '@nestjs/common';
import type { Request, Response } from 'express';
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
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.registerClient(dto);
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
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.validateCredentials(dto.email, dto.password);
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
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax' });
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

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { join } from 'path';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // ── Middlewares ──────────────────────────────────────────────────────────
  // cookie-parser : lit req.cookies — indispensable pour JwtCookieGuard
  app.use(cookieParser());

  // ValidationPipe global : valide et nettoie les DTOs (class-validator)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,           // Supprime les champs non déclarés dans le DTO
      forbidNonWhitelisted: true, // Rejette les requêtes avec champs inconnus
      transform: true,            // Convertit les types automatiquement
    }),
  );

  // ── Assets statiques (images produits) ──────────────────────────────────
  app.useStaticAssets(join(__dirname, '..', 'public'));

  // ── Préfixe API global ───────────────────────────────────────────────────
  app.setGlobalPrefix('api');

  // ── CORS ─────────────────────────────────────────────────────────────────
  // credentials:true nécessaire pour que le browser envoie les cookies HttpOnly
  // origin explicite (jamais '*' avec credentials)
  const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:8080';
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();

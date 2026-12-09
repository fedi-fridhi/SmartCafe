import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { tap, catchError, throwError } from 'rxjs';
import type { Request, Response, NextFunction } from 'express';
import { allowedMutationOrigin } from './auth/request-origin.js';
import { mutationEvent } from './live/socket-events.js';
import { SocketService } from './live/socket.service.js';
import { ForbiddenException, Logger, ValidationPipe, ServiceUnavailableException } from '@nestjs/common';
import { join } from 'path';
import cookieParser from 'cookie-parser';
import { DataSource } from 'typeorm';
import { configureGuestRateLimit } from './shared/guest-rate-limit.js';
import { assertSchemaReady } from './schema-readiness.js';
import { AppModule } from './app.module.js';
import { LiveService } from './live/live.service.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  try {await assertSchemaReady(app.get(DataSource));} catch(e){Logger.error(e instanceof Error?e.message:'Vérification du schéma impossible','Schema');await app.close();process.exitCode=1;return;}

  configureGuestRateLimit(app.get(DataSource));
  app.enableShutdownHooks();

  // Only enable when network topology prevents direct access to the backend.
  const proxyHops=Number(process.env.TRUST_PROXY_HOPS??0);
  if(Number.isInteger(proxyHops)&&proxyHops>0&&proxyHops<=2)app.set('trust proxy',proxyHops);
  const live = app.get(LiveService);
  const sockets = app.get(SocketService);
  app.useGlobalInterceptors({
    intercept(context, next) {
      const req = context.switchToHttp().getRequest<Request>();
      return next.handle().pipe(tap(result => {
        const event = mutationEvent(req.method, req.path, result?.status);
        if (!event || result?.replayed || result?.approval) return; // approvals emit only their authorized signals after commit
        live.changed();
        void sockets.publish(event, result ?? {}).catch(() => Logger.warn('Signal temps réel indisponible'));
      }),catchError(error=>{if(['ER_LOCK_WAIT_TIMEOUT','ER_LOCK_DEADLOCK'].includes(error?.driverError?.code??error?.code)){Logger.warn('Transaction MySQL bloquée ou concurrente ; opération interrompue.','Database');return throwError(()=>new ServiceUnavailableException({message:'Base de données temporairement occupée. Réessayez après quelques instants.',code:'DB_BUSY'}));}return throwError(()=>error);}));
    },
  });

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
  const explicitOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173,http://127.0.0.1:5173')
    .split(',').map(value => value.trim()).filter(Boolean);
  const allowLanDevelopment = process.env.NODE_ENV !== 'production';
  const isAllowedOrigin = (origin:string) => explicitOrigins.includes(origin) || (allowLanDevelopment && /^http:\/\/(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):8080$/.test(origin));
  const corsOrigin = (origin: string | undefined, cb: (err: Error | null, allowed?: boolean) => void) => {
    if (!origin || isAllowedOrigin(origin)) return cb(null, true);
    if (allowLanDevelopment) Logger.warn(`CORS origine refusée : ${JSON.stringify(origin)}`);
    cb(new ForbiddenException('Origine non autorisée'));
  };
  app.use((req:Request,res:Response,next:NextFunction)=>{
    if(!allowedMutationOrigin(req.method,req.get('origin'),req.get('sec-fetch-site'),req.get('cookie'),!allowLanDevelopment,isAllowedOrigin)){
      res.status(403).json({message:'Origine de la requête non autorisée'});return;
    }
    next();
  });
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  sockets.attach(app.getHttpServer(), corsOrigin);
  await app.listen(process.env.PORT ?? 3000, process.env.HOST ?? '0.0.0.0');
}
bootstrap();

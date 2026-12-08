import { Global, Module } from '@nestjs/common';
import { LiveController } from './live.controller.js';
import { LiveService } from './live.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { SocketService } from './socket.service.js';

@Global()
@Module({ imports: [AuthModule], controllers: [LiveController], providers: [LiveService, SocketService], exports: [LiveService, SocketService] })
export class LiveModule {}

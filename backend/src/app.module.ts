import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GuestSessionController } from './auth/guest-session.controller.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ProductsModule } from './products/products.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { TablesModule } from './tables/tables.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { ClientModule } from './client/client.module.js';
import { LoyaltyModule } from './loyalty/loyalty.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { LiveModule } from './live/live.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: typeof __dirname === 'string' ? join(__dirname, '..', '.env') : join(process.cwd(), '.env'),
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'mysql' as const,
        host: cfg.get<string>('DB_HOST', '127.0.0.1'),
        port: cfg.get<number>('DB_PORT', 3306),
        username: cfg.get<string>('DB_USERNAME', 'smartcafe_user'),
        password: cfg.get<string>('DB_PASSWORD', ''),
        database: cfg.get<string>('DB_DATABASE', 'smartcafe_db'),
        autoLoadEntities: true,
        synchronize: false,
        extra: { connectionLimit: Number(cfg.get("DB_POOL_SIZE", 10)), queueLimit: 100 },
      }),
    }),

    ProductsModule,
    UsersModule,
    AuthModule,
    TablesModule,
    ReservationsModule,
    OrdersModule,
    ClientModule,
    LoyaltyModule,
    NotificationsModule,
    LiveModule,
  ],
  controllers: [AppController, GuestSessionController],
  providers: [AppService],
})
export class AppModule {}

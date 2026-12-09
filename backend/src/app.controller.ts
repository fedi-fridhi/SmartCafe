import { Controller, Get, Optional, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService, @Optional() private readonly db?:DataSource) {}

  @Get('healthz')
  async health(){try{if(!this.db)throw new Error();await this.db.query('SELECT 1');return {status:'ok'};}catch{throw new ServiceUnavailableException('Service indisponible');}}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}

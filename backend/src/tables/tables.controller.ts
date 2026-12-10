import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateTableDto } from './dto/create-table.dto.js';
import { UpdateTableDto } from './dto/update-table.dto.js';
import { UpdateCleanlinessDto } from './dto/update-cleanliness.dto.js';
import type { Request } from 'express';
import { ConsumptionService } from './consumption.service.js';
import { TablesService } from './tables.service.js';

@Controller('tables')
export class TablesController {
  constructor(private readonly service: TablesService, private readonly consumption: ConsumptionService) {}

  @Get('consumption') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant','serveur','client')
  consumptionStatus(@Req() req:Request & {user:{id:number;role:string}}){return this.consumption.list(req.user.role==='client'?req.user.id:undefined); }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Post()
  create(@Body() dto: CreateTableDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTableDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.service.remove(id); }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/deactivate')
  deactivate(@Param('id', ParseIntPipe) id: number) {
    return this.service.deactivate(id);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/reactivate')
  reactivate(@Param('id', ParseIntPipe) id: number) {
    return this.service.reactivate(id);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Patch(':id/status')
  updateOperationalStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTableDto) {
    return this.service.updateOperationalStatus(id, dto.status);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Patch(':id/cleanliness')
  updateCleanliness(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCleanlinessDto) {
    return this.service.updateCleanliness(id, dto.cleanliness);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Post(':id/departure')
  checkoutTable(@Param('id', ParseIntPipe) id: number) {
    return this.service.checkoutTable(id);
  }
}

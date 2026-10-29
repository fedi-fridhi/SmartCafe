import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateRewardDto } from './dto/create-reward.dto.js';
import { UpdateLoyaltySettingDto } from './dto/update-loyalty-setting.dto.js';
import { UpdateRewardDto } from './dto/update-reward.dto.js';
import { LoyaltyService } from './loyalty.service.js';

@Controller('loyalty')
@UseGuards(JwtCookieGuard, RolesGuard)
export class LoyaltyController {
  constructor(private readonly service: LoyaltyService) {}

  @Get('me')
  @Roles('client')
  me(@Req() req: Request) { return this.service.getClientSummary(this.userId(req)); }

  @Post('me/rewards/:id/redeem')
  @Roles('client')
  redeem(@Param('id', ParseIntPipe) id: number, @Req() req: Request) { return this.service.redeem(this.userId(req), id); }

  @Get('rewards')
  @Roles('gerant')
  rewards() { return this.service.listRewards(); }

  @Post('rewards')
  @Roles('gerant')
  create(@Body() dto: CreateRewardDto) { return this.service.createReward(dto); }

  @Patch('rewards/:id')
  @Roles('gerant')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRewardDto) { return this.service.updateReward(id, dto); }

  @Patch('rewards/:id/deactivate')
  @Roles('gerant')
  deactivate(@Param('id', ParseIntPipe) id: number) { return this.service.deactivateReward(id); }

  @Get('settings')
  @Roles('gerant')
  settings() { return this.service.getSettings(); }

  @Patch('settings')
  @Roles('gerant')
  updateSettings(@Body() dto: UpdateLoyaltySettingDto) { return this.service.updateSettings(dto); }

  private userId(req: Request) { return (req as Request & { user: { id: number } }).user.id; }
}

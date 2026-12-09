import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateTeamUserDto } from './dto/create-team-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

/**
 * Tous les endpoints nécessitent d'être authentifié (JwtCookieGuard)
 * ET d'avoir le rôle gérant (RolesGuard + @Roles).
 */
@Controller('users')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('gerant')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** GET /api/users — liste des serveurs (gérant uniquement) */
  @Get()
  findAll() {
    return this.usersService.findAllServeurs();
  }

  /** POST /api/users — crée un compte serveur (gérant uniquement) */
  @Post()
  create(@Body() dto: CreateTeamUserDto) {
    return this.usersService.createServeur(dto, dto.role ?? 'serveur');
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    return this.usersService.updateServeur(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.usersService.removeServeur(id); }

  /** PATCH /api/users/:id/deactivate — désactive un serveur (gérant uniquement) */
  @Patch(':id/deactivate')
  deactivate(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.deactivate(id);
  }

  /** PATCH /api/users/:id/reactivate — réactive un serveur (gérant uniquement) */
  @Patch(':id/reactivate')
  reactivate(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.reactivate(id);
  }
}

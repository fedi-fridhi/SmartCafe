import { Body, ConflictException, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { DataSource } from 'typeorm';
import type { Request } from 'express';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UsersService } from './users.service.js';
import { UserEntity, type UserRole } from './user.entity.js';
class StaffDto extends CreateUserDto {
  @IsIn(['admin','gerant','barista','serveur']) role: UserRole;
}
class AccessDto {
  @IsOptional() @IsBoolean() active?:boolean;
  @IsOptional() @IsIn(['admin','gerant','barista','serveur','client']) role?:UserRole;
}
@Controller('admin/users')
@UseGuards(JwtCookieGuard,RolesGuard) @Roles('admin')
export class AdminController {
  constructor(private db:DataSource, private users:UsersService) {}
  @Get() list(@Query('after') after='0') {
    return this.db.query('SELECT id,name,email,role,active FROM users WHERE id>? ORDER BY id LIMIT 100',[Math.max(0,Number(after)||0)]);
  }
  @Post() create(@Body() dto:StaffDto) { return this.users.createServeur(dto,dto.role); }
  @Patch(':id') async access(@Param('id',ParseIntPipe) id:number,@Body() dto:AccessDto,@Req() req:Request & {user:{id:number}}) {
    if (id===req.user.id || (!dto.role && typeof dto.active!=='boolean')) throw new ConflictException('Modification des permissions impossible');
    await this.db.transaction(async manager=>{
      const user = await manager.findOneOrFail(UserEntity,{where:{id},lock:{mode:'pessimistic_write'}});
      if((dto.role&&dto.role!==user.role)||(typeof dto.active==='boolean'&&dto.active!==user.active))user.sessionVersion=Number(user.sessionVersion??0)+1;
      if (dto.role) user.role=dto.role;
      if (typeof dto.active==='boolean') user.active=dto.active;
      await manager.save(user);
    });
    return {ok:true};
  }
}

import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsNumber, IsString, Length, Max, Min } from 'class-validator';
import { DataSource } from 'typeorm';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

class FlavorDto {
  @IsString() @Length(1,40) name: string;
  @IsNumber({maxDecimalPlaces:2}) @Min(0) @Max(9999.99) price:number;
  @IsBoolean() active:boolean;
  @IsArray() @ArrayMaxSize(200) @ArrayUnique() @IsString({each:true}) @Length(1,10,{each:true}) productIds:string[];
}
type Row={id:number;name:string;price:string|number;active:boolean|number;productId:string|null};
export function groupFlavors(rows:Row[]){
 const map=new Map<number,{id:number;name:string;price:number;active:boolean;productIds:string[]}>();
 for(const row of rows){let entry=map.get(row.id);if(!entry){entry={id:row.id,name:row.name,price:Number(row.price),active:!!row.active,productIds:[]};map.set(row.id,entry);}if(row.productId)entry.productIds.push(row.productId);}
 return [...map.values()];
}
@Controller('coffee-flavors')
export class CoffeeFlavorsController {
 constructor(private readonly db:DataSource){}
 @Get() async catalog(){return groupFlavors(await this.db.query(`SELECT f.id,f.name,f.price,f.active,p.id AS productId FROM coffee_flavors f JOIN coffee_flavor_products a ON a.flavor_id=f.id AND a.active=1 JOIN products p ON p.id=a.product_id AND p.category='cafes' AND p.archived=0 WHERE f.active=1 ORDER BY f.name,f.id,p.id`));}
 @Get('managed') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
 async managed(){return groupFlavors(await this.db.query(`SELECT f.id,f.name,f.price,f.active,p.id AS productId FROM coffee_flavors f LEFT JOIN coffee_flavor_products a ON a.flavor_id=f.id AND a.active=1 LEFT JOIN products p ON p.id=a.product_id AND p.category='cafes' AND p.archived=0 ORDER BY f.name,f.id,p.id`));}
 @Post() @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
 create(@Body() dto:FlavorDto){return this.save(dto);}
 @Patch(':id') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
 update(@Param('id',ParseIntPipe) id:number,@Body() dto:FlavorDto){return this.save(dto,id);}
 private async save(dto:FlavorDto,id?:number){
  const name=dto.name.trim();if(!name)throw new BadRequestException('Nom de l’arôme obligatoire');
  return this.db.transaction(async m=>{
   const products=Array.from(new Set(dto.productIds)).sort();
   if(products.length){const rows=await m.query(`SELECT id FROM products WHERE category='cafes' AND archived=0 AND id IN (${products.map(()=>'?').join(',')}) ORDER BY id FOR UPDATE`,products);if(rows.length!==products.length)throw new BadRequestException('Sélectionnez uniquement des cafés actifs.');}
   let flavorId=id;
   if(id===undefined){const result=await m.query('INSERT INTO coffee_flavors(name,price,active) VALUES (?,?,?)',[name,dto.price,dto.active]);flavorId=Number(result.insertId);}
   else {const [row]=await m.query('SELECT id FROM coffee_flavors WHERE id=? FOR UPDATE',[id]);if(!row)throw new NotFoundException('Arôme introuvable');await m.query('UPDATE coffee_flavors SET name=?,price=?,active=? WHERE id=?',[name,dto.price,dto.active,id]);}
   await m.query('UPDATE coffee_flavor_products SET active=FALSE WHERE flavor_id=?',[flavorId]);
   for(const productId of products)await m.query('INSERT INTO coffee_flavor_products(flavor_id,product_id,active) VALUES (?,?,TRUE) ON DUPLICATE KEY UPDATE active=TRUE',[flavorId,productId]);
   return {id:flavorId,name,price:dto.price,active:dto.active,productIds:products};
  });
 }
}

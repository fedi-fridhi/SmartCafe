import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { OrderEntity } from '../src/orders/order.entity.js';
import { OrderItemEntity } from '../src/orders/order-item.entity.js';
import { LoyaltyService } from '../src/loyalty/loyalty.service.js';
import { TableEmailAccessService } from '../src/orders/table-email-access.service.js';
import { TablesService } from '../src/tables/tables.service.js';
import { TableEntity } from '../src/tables/table.entity.js';
import { receiptPdf } from '../src/orders/receipt-pdf.js';
import { tablePerformance } from '../src/orders/table-performance.js';
import { ComplaintsController } from '../src/complaints/complaints.controller.js';
import { ReservationsService } from '../src/reservations/reservations.service.js';
import { GuestVerificationService } from '../src/reservations/guest-verification.service.js';
import { ReservationEntity } from '../src/reservations/reservation.entity.js';
import { EmailService } from '../src/email/email.service.js';
import { CatalogCache } from '../src/products/catalog-cache.js';

// The outer transaction owns every fixture. Service transactions use MySQL savepoints.
it('MySQL : réservation, réclamation, service, deux encaissements, reçu et départ', async () => {
  if (process.env.DB_DATABASE!=='smartcafe_e2e'||!['localhost','127.0.0.1'].includes(process.env.DB_HOST ?? 'localhost')) throw new Error('Base locale de test requise');
  const module = await Test.createTestingModule({imports:[AppModule]}).compile();
  const db = module.get(DataSource), runner = db.createQueryRunner();
  await runner.connect();
  await runner.startTransaction();
  try {
    const manager = runner.manager, query = runner.query.bind(runner);
    const scope = { transaction:manager.transaction.bind(manager),query,getRepository:manager.getRepository.bind(manager),
      createQueryRunner:()=>({manager,connect:async()=>{},startTransaction:()=>runner.startTransaction(),commitTransaction:()=>runner.commitTransaction(),rollbackTransaction:()=>runner.rollbackTransaction(),release:async()=>{}}),
    } as unknown as DataSource;
    const tag=randomUUID(), productId=randomBytes(5).toString('hex');
    const [clientId,staffId] = await Promise.all(['client','gerant'].map(async role=>(await query('INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)',['Test',role+tag+'@example.test','inactif',role])).insertId));
    const tableNumber=1000000+randomBytes(3).readUIntBE(0,3);
    const tableId=(await query("INSERT INTO cafe_tables(table_number,capacity,zone) VALUES (?,4,'Test')",[tableNumber])).insertId;
    await query("INSERT INTO products(id,name,description,price,cost_price,category,image) VALUES (?,'Test','Test',10,3,'cafes','')",[productId]);
    const mail = {enqueue:async()=>{},kick:()=>{}} as unknown as EmailService;
    const guest=new GuestVerificationService(scope,mail);
    const bookings=new ReservationsService(manager.getRepository(ReservationEntity),scope,mail,guest);
    const start=new Date();start.setUTCDate(start.getUTCDate()+1);start.setUTCHours(10,0,0,0);
    const dto={visitorName:'Test Client',email:'test@example.test',partySize:2,tableId,startsAt:start.toISOString()};
    const booking=await bookings.create(dto,clientId);
    await expect(bookings.create(dto,clientId)).rejects.toThrow(/déjà réservée/);
    await bookings.setStatus(booking.id,'confirmee');
    const orders=new OrdersService(manager.getRepository(OrderEntity),manager.getRepository(OrderItemEntity),scope,module.get(LoyaltyService),{invalidate:async()=>{}} as CatalogCache);
    const complaints=new ComplaintsController(scope,bookings,orders);
    const request={user:{id:clientId},ip:'localhost'} as any;
    const complaint=await complaints.create({subject:'Suivi',description:'Question de test',reservationId:booking.id},request);
    await complaints.reply(complaint.id,{status:'RESOLVED',response:'Réponse du gérant'});
    expect((await complaints.mine(request))[0].response).toBe('Réponse du gérant');
    const tables=new TablesService(manager.getRepository(TableEntity));
    await tables.updateOperationalStatus(tableId,'occupee');
    const access=new TableEmailAccessService(scope,guest);
    const account={id:clientId,email:'client'+tag+'@example.test',role:'client'};
    const presence=await access.requestPresence(tableId,account.email,'Test Client',randomBytes(32).toString('hex'),account);
    await access.decidePresence(presence.id,true,staffId);
    const {token:tableCode}=await access.activateClient(tableId,account);
    const order=await orders.create({tableId,tableCode,requestKey:randomUUID(),items:[{productId,quantity:1}]},clientId,'client');
    if(!('id' in order))throw new Error('La commande ordinaire doit être créée immédiatement');
    for (const status of ['acceptee','en_preparation','prete','servie'] as const) await orders.updateStatus(order.id,status);
    const key=randomUUID();
    const first=await orders.recordPayment(order.id,staffId,'especes',4,key,1);
    expect(first.remaining).toBe(6);
    expect((await orders.recordPayment(order.id,staffId,'especes',4,key,1)).receiptId).toBe(first.receiptId);
    await expect(tables.checkoutTable(tableId)).rejects.toThrow(/non réglée/);
    const last=await orders.recordPayment(order.id,staffId,'carte_sur_place',6,randomUUID(),0);
    expect(last).toMatchObject({remaining:0,status:'payee'});
    await expect(orders.recordPayment(order.id,staffId,'especes',6,randomUUID())).rejects.toThrow(/réglée/);
    const receipt=await orders.getReceipt(order.id,clientId,'client');
    expect(receipt).toMatchObject({remaining:0,tableNumber});
    const parts:Buffer[]=[];
    for await (const part of receiptPdf(receipt,receipt.payments[0]!)) parts.push(Buffer.from(part));
    expect(Buffer.concat(parts).subarray(0,5).toString()).toBe('%PDF-');
    expect(await tables.checkoutTable(tableId)).toMatchObject({status:'libre',cleanliness:'a_nettoyer'});
    const [{today}]=await query("SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') AS today");
    const stats=(await tablePerformance(scope,today,today)).find((r:any)=>r.tableNumber===tableNumber);
    expect([Number(stats.revenue),Number(stats.tips),Number(stats.averageBasket)]).toEqual([10,1,10]);
    await query('UPDATE payment_records SET created_at=CURRENT_DATE()-INTERVAL 1 DAY WHERE request_key=?',[key]);
    const [{yesterday}]=await query("SELECT DATE_FORMAT(CURRENT_DATE()-INTERVAL 1 DAY,'%Y-%m-%d') AS yesterday");
    const previous=(await tablePerformance(scope,yesterday,yesterday)).find((r:any)=>r.tableNumber===tableNumber);
    const current=(await tablePerformance(scope,today,today)).find((r:any)=>r.tableNumber===tableNumber);
    expect([Number(previous.revenue),Number(previous.costOfGoods),previous.averageBasket]).toEqual([4,0,null]);
    expect([Number(current.revenue),Number(current.costOfGoods),Number(current.averageBasket)]).toEqual([6,3,10]);
    // Logical archival must not delete historical complaints, payments or a real table session.
    await expect(bookings.changeLifecycle(booking.id,'complete')).resolves.toMatchObject({status:'terminee'});
    const [archived] = await query('SELECT status FROM reservations WHERE id=?',[booking.id]);
    expect(archived.status).toBe('terminee');
    expect((await complaints.mine(request))[0].response).toBe('Réponse du gérant');
    expect(await orders.getReceipt(order.id,clientId,'client')).toMatchObject({remaining:0});
    expect((await bookings.findAvailability(start.toISOString(),'2')).some(t=>t.id===tableId)).toBe(true);
    expect(await bookings.create(dto,clientId)).toMatchObject({status:'en_attente'});
    const [tableAfter] = await query('SELECT status, cleanliness FROM cafe_tables WHERE id=?',[tableId]);
    expect(tableAfter).toMatchObject({status:'libre',cleanliness:'a_nettoyer'});

  } finally {await runner.rollbackTransaction();await runner.release();await module.close();}
},30000);

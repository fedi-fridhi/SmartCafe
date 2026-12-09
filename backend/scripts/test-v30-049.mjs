import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {io} from 'socket.io-client';
const require=createRequire(import.meta.url);
const {isDrinkOption,resolveCoffeeOption}=require('../dist/orders/order-options.js');
const {validateOrderLines}=require('../dist/orders/order-protection.js');
const {cashTender,paymentTipCents}=require('../dist/orders/payment-money.js');
const {SocketService}=require('../dist/live/socket.service.js');
test('configured flavors are scoped by product, legacy alias and numeric ID',()=>{
 const rows=[{id:4,name:'Caramel',price:'0.70',productId:'c1',legacyKey:'caramel'}];
 assert.equal(resolveCoffeeOption(rows,'c1','flavor:4'),rows[0]);assert.equal(resolveCoffeeOption(rows,'c1','caramel'),rows[0]);assert.equal(resolveCoffeeOption(rows,'c2','flavor:4'),undefined);
 for(const option of ['flavor:0','flavor:-1','flavor:4294967296','unknown'])assert.equal(isDrinkOption(option),false);
});
test('flavor variants cannot evade product quantity cap',()=>{
 const items=[{productId:'c1',quantity:3,option:'flavor:1'},{productId:'c1',quantity:3,option:'flavor:2'}];assert.throws(()=>validateOrderLines({items}));assert.equal(validateOrderLines({items:[{...items[0],quantity:2},items[1]]}).get('c1'),5);
});
test('cash change includes tip without inflating principal; TPE rejects cash tender',()=>{
 assert.deepEqual(cashTender('especes',50,2500,paymentTipCents(3,2500)),{cashReceived:50,cashChange:22});assert.throws(()=>cashTender('especes',27,2500,300));assert.throws(()=>cashTender('carte',50,2500,300));
});
test('public websocket receives only payload-free table availability signal', {timeout:6000}, async()=>{
 const db={query:async()=>[],getRepository:()=>({findOneBy:async()=>null})};const service=new SocketService({verify:()=>{throw Error('no auth');}},db,{});const http=createServer();let socket;
 try{service.attach(http,(_o,cb)=>cb(null,true));http.listen(0,'127.0.0.1');await once(http,'listening');socket=io(`http://127.0.0.1:${http.address().port}`,{path:'/api/socket.io',transports:['websocket'],auth:{kind:'public-availability'},reconnection:false});await Promise.race([once(socket,'connect'),once(socket,'connect_error').then(([e])=>{throw e;})]);const event=once(socket,'table.availability.changed');service.notifyAvailability();assert.deepEqual(await event,[]);}finally{socket?.disconnect();await service.onApplicationShutdown();if(http.listening)await new Promise(r=>http.close(r));}
});

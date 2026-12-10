import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {io} from 'socket.io-client';
const require=createRequire(import.meta.url);
const {SocketService}=require('../dist/live/socket.service.js');
test('live websocket is disconnected after persisted session version changes', {timeout:22000}, async()=>{
 const saved=process.env.REDIS_URL;delete process.env.REDIS_URL;
 const user={id:1,email:'staff@example.test',role:'serveur',active:true,sessionVersion:0};
 const db={query:async()=>[],getRepository:()=>({findOneBy:async()=>user})};
 const jwt={verify:()=>({sub:1,email:user.email,role:'serveur',sv:0,exp:Date.now()/1000+60})};
 const service=new SocketService(jwt,db,{isVerified:async()=>true});const http=createServer();let socket;
 try {service.attach(http,(_o,cb)=>cb(null,true));http.listen(0,'127.0.0.1');await once(http,'listening');socket=io(`http://127.0.0.1:${http.address().port}`,{path:'/api/socket.io',transports:['websocket'],extraHeaders:{Cookie:'smartcafe_token=test'},reconnection:false});await Promise.race([once(socket,'connect'),once(socket,'connect_error').then(([err])=>{throw err;})]);const disconnected=once(socket,'disconnect');user.sessionVersion++;const [reason]=await disconnected;assert.equal(reason,'io server disconnect');}finally{socket?.disconnect();await service.onApplicationShutdown();if(http.listening)await new Promise(r=>http.close(r));if(saved!==undefined)process.env.REDIS_URL=saved;}
});

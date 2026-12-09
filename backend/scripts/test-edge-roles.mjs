// Launch only from test-isolated-mysql.mjs --edge. Each role has its own cookie jar.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve,join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import '../test/require-test-db.cjs';

const children=[];
const profile=process.env.EDGE_PROFILE;
assert.ok(profile);
async function port() {
  const socket=createServer().listen(0,'127.0.0.1');
  await once(socket,'listening');
  const result=socket.address().port;
  await new Promise(done=>socket.close(done));
  return result;
}
async function until(check,description) {
  for (let i=0;i<80;i++) {
    const value=await check().catch(()=>false);
    if (value) return value;
    await delay(250);
  }
  throw new Error(description);
}
function launch(binary,args,options={}) {
  const child=spawn(binary,args,{windowsHide:true,stdio:'ignore',...options});
  children.push(child);
  return child;
}
const api='http://127.0.0.1:'+await port();
const web='http://127.0.0.1:'+await port();
const env={...process.env,HOST:'127.0.0.1',PORT:new URL(api).port,CORS_ORIGIN:web,VITE_API_URL:api+'/api'};
const db=await mysql.createConnection({host:env.DB_HOST,port:Number(env.DB_PORT),user:env.DB_USERNAME,password:env.DB_PASSWORD,database:env.DB_DATABASE});
const password=randomBytes(18).toString('hex');
const roles=['admin','gerant','barista','serveur','client'];
let ws;
try {
  const hash=await bcrypt.hash(password,10);
  for(const role of roles) {
    const email=role+'@edge.example.test';
    const [row]=await db.execute('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)',[role,email,hash,role]);
    await db.execute('INSERT INTO user_email_verifications(user_id,email,verified_at) VALUES(?,?,UTC_TIMESTAMP())',[row.insertId,email]);
  }
  launch(process.execPath,['dist/main.js'],{env});
  launch(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',new URL(web).port,'--strictPort'],{env,cwd:resolve('../frontendcafe')});
  for(const url of [api+'/api',web+'/connexion']) await until(async()=>(await fetch(url)).ok,'Service indisponible '+url);
  launch(env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless=new','--remote-debugging-port=0','--no-first-run','--disable-background-timer-throttling','--disable-renderer-backgrounding','--user-data-dir='+profile,'about:blank']);
  const info=await until(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),'Edge CDP indisponible');
  const [debug,path]=info.trim().split(/\r?\n/);
  ws=new WebSocket('ws://127.0.0.1:'+debug+path);
  await once(ws,'open');
  let id=0;
  const pending=new Map(), exceptions=[];
  ws.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(msg.method==='Runtime.exceptionThrown') exceptions.push(msg.params.exceptionDetails.text);
    const callback=pending.get(msg.id);
    if(callback){ pending.delete(msg.id);callback(msg); }
  };
  function command(method,params={},sessionId) {
    const key=++id;
    return new Promise((done,fail)=>{
      const timer=setTimeout(()=>{pending.delete(key);fail(new Error(method+' timeout'));},8000);
      pending.set(key,msg=>{clearTimeout(timer);msg.error?fail(new Error(msg.error.message)):done(msg.result);});
      ws.send(JSON.stringify({id:key,method,params,sessionId}));
    });
  }
  const sessions={};
  for(const role of ['guest',...roles]) {
    const {browserContextId}=await command('Target.createBrowserContext');
    const {targetId}=await command('Target.createTarget',{url:'about:blank',browserContextId});
    const {sessionId}=await command('Target.attachToTarget',{targetId,flatten:true});
    const page=(method,params)=>command(method,params,sessionId);
    const evaluate=async(expression)=>(await page('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
    await page('Runtime.enable');
    await page('Page.navigate',{url:web+'/connexion'});
    await until(()=>evaluate("document.readyState==='complete' && Object.keys(document.querySelector('input[type=password]')||{}).some(k=>k.startsWith('__reactProps'))"),'Hydratation du formulaire de connexion');
    const adminStatus=()=>evaluate("fetch("+JSON.stringify(api+'/api/admin/users')+",{credentials:'include'}).then(r=>r.status)");
    sessions[role]={page,evaluate,adminStatus};
    if(role==='guest') {assert.equal(await adminStatus(),401);console.log('PASS guest anonyme');continue;}
    for(const [type,value] of Object.entries({email:role+'@edge.example.test',password})) {
      await evaluate("document.querySelector('input[type="+type+"]').focus()");
      await page('Input.insertText',{text:value});
    }
    await evaluate("document.querySelector('button[type=submit]').click()");
    const route='/'+(role==='admin'?'gerant':role);
    await until(()=>evaluate('location.pathname==='+JSON.stringify(route)),role+' redirection');
    await page('Page.reload',{ignoreCache:true});
    await until(()=>evaluate("document.readyState==='complete' && location.pathname==="+JSON.stringify(route)),role+' rechargement');
    assert.equal(await adminStatus(),role==='admin'?200:403);
    console.log('PASS '+role+' connexion, redirection, rechargement et droits');
  }
  async function request(role,path,method='GET',body) {
    const options={method,credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
    const result=await sessions[role].evaluate('fetch('+JSON.stringify(api+'/api'+path)+','+JSON.stringify(options)+').then(async r=>({status:r.status,data:await r.json().catch(()=>null)}))');
    assert.ok(result?.status>=200 && result.status<300,role+' '+method+' '+path+' HTTP '+result?.status);
    return result.data;
  }
  async function button(role,label,articleText='') {
    const {page,evaluate}=sessions[role];
    await page('Page.bringToFront');
    const target=`Array.from(document.querySelectorAll('button')).find(b=>!b.disabled && b.innerText.trim()===${JSON.stringify(label)} && (!${JSON.stringify(articleText)} || b.closest('article')?.innerText.includes(${JSON.stringify(articleText)})))`;
    await until(()=>evaluate('Boolean('+target+')'),role+' bouton '+label);
    await evaluate(target+'.click()');
  }
  const [[table]]=await db.query("SELECT id,table_number FROM cafe_tables WHERE status='libre' AND zone IN ('Salle','Terrasse','Salon') ORDER BY id LIMIT 1");
  const productId=randomBytes(5).toString('hex');
  await db.execute("INSERT INTO products(id,name,description,price,cost_price,category,image,available) VALUES(?,'Edge café','Test',5,2,'cafes','',1)",[productId]);
  const slot=new Date();slot.setUTCDate(slot.getUTCDate()+2);slot.setUTCHours(10,0,0,0);
  const booking=await request('client','/reservations','POST',{visitorName:'Client Edge',email:'client@edge.example.test',startsAt:slot.toISOString(),partySize:1,tableId:table.id});
  await request('gerant','/reservations/'+booking.id+'/confirm','PATCH');
  await request('serveur',`/tables/${table.id}/status`,'PATCH',{status:'occupee'});
  await request('serveur','/orders/table-access/authorize','POST',{tableId:table.id,email:'client@edge.example.test'});
  await request('client','/orders/table-access/client','POST',{tableId:table.id});
  const cart={tableId:table.id,requestKey:crypto.randomUUID(),items:[{productId,quantity:1}]};
  const order=await request('client','/orders','POST',cart);
  for(const label of ['Accepter','Commencer','Marquer prête']) await button('barista',label,order.reference);
  await button('serveur','Marquer servie',order.reference);
  await until(async()=>(await request('client','/orders/'+order.id+'/receipt')).status==='servie','Commande servie');
  await request('client','/payments/request','POST',{orderId:order.id,method:'CARD_TPE',tip:1});
  await button('serveur','Confirmer le paiement',order.reference);
  const receipt=await until(async()=>{const r=await request('client','/orders/'+order.id+'/receipt');return r.remaining===0 && r;},'Solde nul');
  const pdf=api+'/api/orders/'+order.id+'/receipts/'+receipt.payments[0].id+'/pdf';
  assert.equal(await sessions.client.evaluate('fetch('+JSON.stringify(pdf)+",{credentials:'include'}).then(r=>r.blob()).then(b=>b.slice(0,5).text())"),'%PDF-');
  assert.equal(await sessions.guest.evaluate('fetch('+JSON.stringify(pdf)+",{credentials:'include'}).then(r=>r.status)"),401);
  await button('serveur','Tables');
  for(const label of ['Départ · À nettoyer','Commencer nettoyage','Terminer nettoyage','Installer']) await button('serveur',label,'T'+table.table_number+'\n');
  await until(async()=>{
    const [[occupied]]=await db.execute('SELECT status,cleanliness FROM cafe_tables WHERE id=?',[table.id]);
    return occupied.status==='occupee' && occupied.cleanliness==='propre';
  },'Réoccupation de la table');
  console.log('PASS réservation, cuisine, service, confirmation TPE, reçu privé, départ, nettoyage et réoccupation');
  for(const role of roles) {
    await request(role,'/auth/logout','POST');
    assert.equal(await sessions[role].adminStatus(),401);
  }
  assert.deepEqual(exceptions,[]);
  await command('Browser.close').catch(()=>{});
} finally {
  ws?.close();
  for (const child of children.reverse()) if(child.exitCode===null) child.kill();
  await db.end();
}

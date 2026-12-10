// Called only on the EC2 host after fetching a pre-existing SSM SecureString JSON.
// Never logs parameter values or falls back to an insecure environment.
import {readFile,writeFile,rename,chmod} from 'node:fs/promises';
import dotenv from 'dotenv';
import {pathToFileURL} from 'node:url';
export function runtimeEnv(secrets, {dbHost,dbUser,publicUrl,bucket,region,requireRedis=false,smtpPort='587'}){
 if(!secrets||typeof secrets!=='object'||Array.isArray(secrets))throw Error('Paramètre SSM JSON invalide');
 const demoHttp=/^http:\/\/[A-Za-z0-9.-]+\.us-east-1\.elb\.amazonaws\.com$/.test(publicUrl);
 if(!demoHttp&&!/^https:\/\/[A-Za-z0-9.-]+$/.test(publicUrl))throw Error('Invalid application origin');
 const required=['DB_PASSWORD','JWT_SECRET','MAIL_OUTBOX_SECRET','SMTP_HOST','SMTP_USER','SMTP_PASSWORD','SMTP_FROM'];
 for(const name of required){if(typeof secrets[name]!=='string'||!secrets[name].trim())throw Error(`Paramètre obligatoire absent : ${name}`);}
 if(secrets.JWT_SECRET.length<32||secrets.MAIL_OUTBOX_SECRET.length<32)throw Error('Secrets applicatifs trop courts');
 if(requireRedis&&(typeof secrets.REDIS_URL!=='string'||!secrets.REDIS_URL.startsWith('rediss://')))throw Error('Redis TLS obligatoire pour le profil ASG');
 const optional=['SMTP_PORT','SMTP_SECURE','REDIS_URL','ORDER_MAX_ITEM_QUANTITY','ORDER_MAX_TOTAL_QUANTITY','ORDER_MAX_DISTINCT_PRODUCTS','ORDER_MAX_TOTAL_TND','ORDER_MAX_PENDING_PER_TABLE_SESSION','ORDER_RATE_LIMIT_PER_MINUTE','ORDER_RATE_LIMIT_PER_10_MINUTES','ORDER_IP_RATE_LIMIT_PER_MINUTE','TABLE_ORDER_ACCESS_HOURS','ORDER_PUBLIC_HARD_LIMIT_TND','ORDER_STAFF_HARD_LIMIT_TND','ORDER_APPROVAL_EXPIRY_MINUTES','CONSUMPTION_INTERVAL_HOURS','CONSUMPTION_REMINDER_MINUTES','RECEIPT_BUSINESS_ADDRESS','RECEIPT_BUSINESS_PHONE','RECEIPT_TAX_ID'];
 const values={DB_HOST:dbHost,DB_PORT:'3306',DB_DATABASE:'smartcafe_db',DB_USERNAME:dbUser,PORT:'3000',HOST:'127.0.0.1',CORS_ORIGIN:publicUrl,PUBLIC_APP_URL:publicUrl,PUBLIC_BASE_URL:publicUrl,NODE_ENV:'production',SMARTCAFE_HTTP_DEMO:demoHttp?'true':'false',TRUST_PROXY_HOPS:'2',EMAIL_VERIFICATION_REQUIRED:'true',SMTP_ENABLED:'true',SMTP_PORT:'587',SMTP_SECURE:'false',S3_PRODUCT_IMAGES_BUCKET:bucket,AWS_REGION:region};
 for(const key of [...required,...optional])if(secrets[key]!==undefined){if(typeof secrets[key]!=='string')throw Error(`Valeur JSON attendue sous forme de chaîne : ${key}`);values[key]=secrets[key];}
 if(!['465','587'].includes(smtpPort)||values.SMTP_PORT!==smtpPort||((values.SMTP_SECURE==='true')!==(smtpPort==='465'))||!['true','false'].includes(values.SMTP_SECURE))throw Error('Paramètres SMTP incompatibles avec le port de sortie Terraform : vérifiez SMTP_PORT et SMTP_SECURE.');
 for(const [key,value] of Object.entries(values))if(typeof value!=='string'||/[\r\n\0]/.test(value))throw Error(`Valeur invalide : ${key}`);
 const content=Object.entries(values).map(([k,v])=>{
  const q=["'",'"','`'].find(q=>!v.includes(q));if(!q)throw Error(`Valeur non représentable : ${k}`);return `${k}=${q}${v}${q}`;
 }).join('\n')+'\n';
 const parsed=dotenv.parse(content);for(const [k,v] of Object.entries(values))if(parsed[k]!==v)throw Error(`Valeur dotenv non représentable : ${k}`);
 return content;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [file,dbHost,dbUser,publicUrl,bucket,region,requireRedis,smtpPort='587']=process.argv.slice(2);
  const content=runtimeEnv(JSON.parse(await readFile(file,'utf8')),{dbHost,dbUser,publicUrl,bucket,region,requireRedis:requireRedis==='true',smtpPort});
  await writeFile('.env.runtime.tmp',content,{mode:0o600});await chmod('.env.runtime.tmp',0o600);await rename('.env.runtime.tmp','.env');
  console.log('Configuration runtime installée (valeurs non affichées).');
 }catch(e){console.error(e instanceof SyntaxError?'Paramètre SSM JSON invalide':e.message);process.exitCode=1;}
}

import { describe, expect, it } from '@jest/globals';
import { EmailVerificationService } from './email-verification.service.js';
import { verificationHash } from '../shared/security-utils.js';
import type { UserEntity } from '../users/user.entity.js';

// Repository doubles test the service contract, not MySQL locking or actual SMTP.
describe('Email verification',()=>{
  const user={id:7,email:'client@example.test',active:true} as UserEntity;
  async function scenario(row:Record<string,unknown>, code:string){
    const oldRequired=process.env.EMAIL_VERIFICATION_REQUIRED, oldSecret=process.env.JWT_SECRET;
    process.env.EMAIL_VERIFICATION_REQUIRED='true'; process.env.JWT_SECRET='test-secret';
    const writes:string[]=[];
    const manager={query:async(sql:string)=>{
      if(sql.startsWith('SELECT email, active'))return [{email:user.email,active:true}];
      if(sql.startsWith('SELECT *'))return [row];
      writes.push(sql);return {affectedRows:1};
    }};
    const service=new EmailVerificationService({transaction:async(fn:any)=>fn(manager)} as any,{} as any);
    try{return {result:await service.verify(user,code).catch(e=>e),writes};}
    finally{
      if(oldRequired===undefined)delete process.env.EMAIL_VERIFICATION_REQUIRED;else process.env.EMAIL_VERIFICATION_REQUIRED=oldRequired;
      if(oldSecret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=oldSecret;
    }
  }
  const row=()=>({email:user.email,code_hash:verificationHash('test-secret',user.id,user.email,'123456'),unexpired:1,failed_attempts:0,verified_at:null});
  it('consumes a valid code',async()=>{const r=await scenario(row(),'123456');expect(r.result).toEqual({ok:true});expect(r.writes.some(s=>s.includes('code_hash=NULL'))).toBe(true);});
  it('persists an invalid attempt',async()=>{const r=await scenario(row(),'000000');expect(r.result).toBeInstanceOf(Error);expect(r.writes.some(s=>s.includes('failed_attempts=failed_attempts+1'))).toBe(true);});
  it('rejects an expired or consumed code',async()=>{for(const invalid of [{...row(),unexpired:0},{...row(),verified_at:new Date()},{...row(),failed_attempts:5}]){const r=await scenario(invalid,'123456');expect(r.result).toBeInstanceOf(Error);expect(r.writes).toEqual([]);}});
});

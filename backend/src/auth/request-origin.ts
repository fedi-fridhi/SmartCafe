import { isIP } from 'node:net';
/** Enforce browser mutation origins separately from CORS response headers. */
export function allowedMutationOrigin(method:string,origin:string|undefined,fetchSite:string|undefined,cookie:string|undefined,production:boolean,isAllowed:(origin:string)=>boolean){
 if(['GET','HEAD','OPTIONS'].includes(method.toUpperCase()))return true;
 if(origin)return origin!=='null'&&isAllowed(origin);
 if(fetchSite==='cross-site'||fetchSite==='same-site')return false;
 // Browser POSTs with credentials must have a trusted origin in production.
 if(production&&cookie&&fetchSite!=='same-origin')return false;
 return true;
}

export function socketClientIp(remote:string,forwarded:string|string[]|undefined,hops:number){
 if(!Number.isInteger(hops)||hops<1||hops>2||typeof forwarded!=='string')return remote;
 const ips=forwarded.split(',').map(x=>x.trim());const candidate=ips[ips.length-hops];
 return candidate&&isIP(candidate)?candidate:remote;
}

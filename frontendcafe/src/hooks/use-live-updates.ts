import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useStore } from '@/lib/store';
import { api } from '@/services/api';

type GuestScope = {kind:'reservation';reference:string;code:string}|{kind:'order';name:string;code:string}|{kind:'approval';id:number};
const shared = new Map<string,{socket:Socket;refs:number}>();
function acquire(key:string, auth?:GuestScope) {
  let entry=shared.get(key);
  if(!entry){entry={socket:io(api.socketOrigin(),{path:'/api/socket.io',transports:['websocket'],withCredentials:true,...(auth?{auth}:{})}),refs:0};shared.set(key,entry);}
  entry.refs++; const socket=entry.socket;
  return {socket,release:()=>{if(--entry!.refs===0){socket.disconnect();shared.delete(key);}}};
}
/** Shared authenticated socket, private guest socket, or public availability SSE. */
export function useLiveUpdates(refresh: () => void | Promise<void>, enabled = true, guest?:GuestScope) {
  const { user } = useStore();
  const scope = guest ? JSON.stringify(guest) : "";
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    let pending = false;
    let queued = false;
    let stopped = false;
    let timer: number | undefined;
    const perform = () => {
      if (stopped || document.hidden) return;
      if (pending) { queued = true; return; }
      const delay = 250 - (Date.now() - last);
      if (delay > 0) {
        if (timer === undefined) timer = window.setTimeout(() => { timer = undefined; perform(); }, delay);
        return;
      }
      last = Date.now();
      pending = true;
      queued = false;
      Promise.resolve().then(() => ref.current()).catch(() => {}).finally(() => {
        pending = false;
        if (queued && !stopped) perform();
      });
    };
    const connection = user ? acquire(`user:${user.id}:${user.role}`) : scope ? acquire(scope, JSON.parse(scope) as GuestScope) : null;
    const socket = connection?.socket;
    const reconnect=(reason:string)=>{if(reason==='io server disconnect'&&scope&&!stopped)socket?.connect();};
    socket?.on('disconnect',reconnect);
    socket?.on('connect', perform);
    socket?.onAny(perform);
    const stream = socket || typeof EventSource==='undefined' ? null : new EventSource(api.liveEventsUrl(), { withCredentials: true });
    if (stream) stream.onmessage = (message) => {
      try { if (JSON.parse(message.data)?.changed) perform(); } catch { /* no-op */ }
    };
    // Filet de sécurité si le flux est interrompu ; l'actualisation normale reste événementielle.
    const fallback = window.setInterval(perform, scope ? 45000 : 30000);
    if(socket?.connected)perform();
    const onVisible = () => { if (!document.hidden) perform(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
      socket?.off('disconnect',reconnect); socket?.off('connect',perform); socket?.offAny(perform); connection?.release();
      stream?.close();
      window.clearInterval(fallback);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [enabled, user?.id, user?.role, scope]);
}

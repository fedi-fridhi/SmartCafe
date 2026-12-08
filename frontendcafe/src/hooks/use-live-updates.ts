import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useStore } from '@/lib/store';
import { api } from '@/services/api';

/** Flux SSE (HTTP, sans WebSocket), avec secours et reprise au retour dans l'onglet. */
export function useLiveUpdates(refresh: () => void | Promise<void>, enabled = true) {
  const { user } = useStore();
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    let pending = false;
    const perform = () => {
      if (document.hidden || pending) return;
      const now = Date.now();
      if (now - last < 250) return;
      last = now;
      pending = true;
      Promise.resolve().then(() => ref.current()).catch(() => {}).finally(() => { pending = false; });
    };
    const socket = user ? io(api.socketOrigin(), { path: '/api/socket.io', transports: ['websocket'], withCredentials: true }) : null;
    socket?.on('connect', perform);
    socket?.onAny(perform);
    const stream = socket ? null : new EventSource(api.liveEventsUrl(), { withCredentials: true });
    if (stream) stream.onmessage = (message) => {
      try { if (JSON.parse(message.data)?.changed) perform(); } catch { /* no-op */ }
    };
    // Filet de sécurité si le flux est interrompu ; l'actualisation normale reste événementielle.
    const fallback = window.setInterval(perform, 30000);
    const onVisible = () => { if (!document.hidden) perform(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      socket?.disconnect();
      stream?.close();
      window.clearInterval(fallback);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [enabled, user?.id]);
}

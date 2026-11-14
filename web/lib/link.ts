import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command, ServerMsg, SyncMsg } from '../../shared/types';

export type LinkStatus = 'connecting' | 'open' | 'closed' | 'denied';

/** Sunucuyla canlı bağlantı: durumu alır, komut gönderir, kopunca yeniden bağlanır. */
export function useLink(role: 'panel' | 'sahne' | 'kumanda', pin?: string) {
  const [sync, setSync] = useState<SyncMsg | null>(null);
  const [status, setStatus] = useState<LinkStatus>('connecting');
  const [error, setError] = useState<{ message: string; at: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (role === 'kumanda' && !pin) { setStatus('denied'); return; }
    let stopped = false;
    let retry = 500;
    let timer: number | undefined;
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws?role=${role}${pin ? `&pin=${encodeURIComponent(pin)}` : ''}`);
      wsRef.current = ws;
      setStatus('connecting');
      ws.onopen = () => { retry = 500; setStatus('open'); };
      ws.onmessage = ev => {
        const msg = JSON.parse(ev.data) as ServerMsg;
        if (msg.type === 'sync') setSync(msg);
        else if (msg.type === 'live') setSync(s => (s ? { ...s, live: msg.live } : s));
        else if (msg.type === 'error') setError({ message: msg.message, at: Date.now() });
      };
      ws.onclose = ev => {
        wsRef.current = null;
        if (stopped) return;
        if (ev.code === 4001) { setStatus('denied'); return; }
        setStatus('closed');
        timer = window.setTimeout(connect, retry);
        retry = Math.min(retry * 2, 5000);
      };
    };
    connect();
    return () => { stopped = true; window.clearTimeout(timer); wsRef.current?.close(); };
  }, [role, pin]);

  const send = useCallback((cmd: Command) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(cmd));
    else setError({ message: 'Sunucuya bağlı değil. Komut gönderilemedi.', at: Date.now() });
  }, []);

  return { sync, status, error, send };
}

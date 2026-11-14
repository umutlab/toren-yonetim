import { randomInt, timingSafeEqual } from 'node:crypto';

export function isLoopback(addr: string | undefined): boolean {
  if (!addr) return false;
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

/** Laptop (loopback) her zaman yetkili; ağdaki cihazlar doğru PIN vermeli. */
export function isAuthorized(addr: string | undefined, given: string | undefined, pin: string): boolean {
  if (isLoopback(addr)) return true;
  if (typeof given !== 'string' || given.length !== pin.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(pin));
}

export function makePin(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

/**
 * Bu istek PIN korumalı bir yola mı gidiyor? Yönlendirici yolu çözdüğü için
 * kontrol de çözülmüş (decode) ve normalize edilmiş yol üzerinden yapılır.
 */
export function needsPin(rawUrl: string): boolean {
  let p: string;
  try { p = decodeURIComponent(rawUrl.split('?')[0]); } catch { return true; }
  p = p.toLowerCase().replace(/\\/g, '/').replace(/\/+/g, '/');
  return p.startsWith('/api') || p.startsWith('/media');
}

/** Tarayıcıdan gelen istek bu sunucunun kendi sayfasından mı? (Origin yoksa tarayıcı dışı istemci) */
export function sameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** PIN deneme kilidi: aynı adresten 5 yanlış denemeden sonra 60 sn bekletir. */
export class PinGuard {
  private map = new Map<string, { fails: number; until: number }>();
  constructor(private max = 5, private lockMs = 60_000) {}
  blocked(ip: string, now = Date.now()): boolean {
    return (this.map.get(ip)?.until ?? 0) > now;
  }
  fail(ip: string, now = Date.now()) {
    const e = this.map.get(ip) ?? { fails: 0, until: 0 };
    e.fails += 1;
    if (e.fails >= this.max) { e.until = now + this.lockMs; e.fails = 0; }
    this.map.set(ip, e);
  }
  success(ip: string) { this.map.delete(ip); }
}

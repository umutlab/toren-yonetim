import type { Ceremony, LiveState } from '../shared/types';

const FIRE_WINDOW_MS = 3000;
const WARN_MS = 10_000;

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface TriggerCheck {
  fire?: string;
  warn?: { itemId: string; secondsLeft: number };
  missed?: string;
}

/**
 * Saatli tetikleri değerlendirir (yalnız Canlı modda).
 * Tetik bugünün (veya verilen tarihin) yerel saatine göre hesaplanır.
 * Saati geçmiş ve tetiklenmemiş öğe otomatik çalmaz; "missed" olarak döner.
 */
export function checkTriggers(c: Ceremony, live: LiveState, now: Date, fired: Set<string>): TriggerCheck {
  if (live.mode !== 'live') return {};
  const today = ymd(now);
  const out: TriggerCheck = {};
  for (const [i, item] of c.items.entries()) {
    const t = item.trigger;
    if (!t || fired.has(item.id)) continue;
    // Görevli bu öğeye (ya da ötesine) zaten geldiyse tetik geçersizdir
    if (live.index >= 0 && i <= live.index) continue;
    if (t.date && t.date !== today) continue;
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.time);
    if (!m) continue;
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(m[1]), Number(m[2]), 0, 0).getTime();
    const diff = now.getTime() - at;
    if (diff >= 0 && diff < FIRE_WINDOW_MS) return { fire: item.id };
    if (diff < 0 && -diff <= WARN_MS && !out.warn) out.warn = { itemId: item.id, secondsLeft: Math.ceil(-diff / 1000) };
    if (diff >= FIRE_WINDOW_MS && !out.missed) out.missed = item.id;
  }
  return out;
}

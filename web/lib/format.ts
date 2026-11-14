import type { Item, ItemType, Media } from '../../shared/types';

export function fmt(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec)) return '--:--';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(r).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Bu öğe türü bir medya dosyası gerektirir mi? */
export const NEEDS_MEDIA: Partial<Record<ItemType, 'video' | 'audio' | 'image' | 'av'>> = {
  video: 'video', audio: 'audio', image: 'image', anthem: 'av',
};

export function itemDuration(item: Item, media?: Media): number | undefined {
  if (item.durationSec && ['countdown', 'wait', 'silence', 'image'].includes(item.type)) return item.durationSec;
  return media?.durationSec;
}

export function mediaUrl(file?: string) { return file ? `/media/${encodeURIComponent(file)}` : undefined; }

export function dbToGain(db: number) { return Math.pow(10, db / 20); }

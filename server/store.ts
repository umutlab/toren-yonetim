import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Ceremony, Media } from '../shared/types';

export interface Db {
  ceremonies: Ceremony[];
  media: Media[];
  activeId: string | null;
  settings: { master: number; bg: number };
}

export function emptyDb(): Db {
  return { ceremonies: [], media: [], activeId: null, settings: { master: 1, bg: 0.6 } };
}

/** Veritabanını okur. Yoksa ya da bozuksa boş döner (bozuk dosya yedeklenir). */
export function loadDb(dir: string): Db {
  const file = join(dir, 'db.json');
  if (!existsSync(file)) return emptyDb();
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const base = emptyDb();
    const obj = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
    const num01 = (v: any, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
    const ceremonies = (Array.isArray(raw?.ceremonies) ? raw.ceremonies : [])
      .filter((c: any) => obj(c) && typeof c.id === 'string' && Array.isArray(c.items))
      .map((c: any) => ({
        id: c.id,
        name: typeof c.name === 'string' && c.name ? c.name : 'Adsız tören',
        items: c.items.filter((i: any) => obj(i) && typeof i.id === 'string' && typeof i.type === 'string'),
        bgPlaylist: Array.isArray(c.bgPlaylist) ? c.bgPlaylist.filter((x: any) => typeof x === 'string') : [],
        bgShuffle: c.bgShuffle === true,
        logoMediaId: typeof c.logoMediaId === 'string' ? c.logoMediaId : undefined,
        updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : 0,
      }));
    const media = (Array.isArray(raw?.media) ? raw.media : []).filter((m: any) => obj(m) && typeof m.id === 'string' && typeof m.file === 'string');
    return {
      ceremonies, media,
      activeId: typeof raw?.activeId === 'string' ? raw.activeId : null,
      settings: { master: num01(raw?.settings?.master, base.settings.master), bg: num01(raw?.settings?.bg, base.settings.bg) },
    };
  } catch {
    try { renameSync(file, join(dir, `db.bozuk-${Date.now()}.json`)); } catch { /* yedeklenemedi */ }
    return emptyDb();
  }
}

/**
 * Atomik yazma: önce geçici dosya, sonra yeniden adlandırma. Asla fırlatmaz
 * (Windows'ta Defender/dizinleyici dosyayı kilitleyebilir); başarısızsa false döner.
 */
export function saveDb(dir: string, db: Db): boolean {
  const file = join(dir, 'db.json');
  const tmp = `${file}.tmp`;
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    renameSync(tmp, file);
    return true;
  } catch (e) {
    console.error('Kayıt yazılamadı, yeniden denenecek:', (e as Error).message);
    return false;
  }
}

import type { Ceremony, Command, Item, ItemType, LiveState } from '../shared/types';
import { TYPE_LABEL, defaultItem } from './policy';

const ITEM_TYPES = new Set(Object.keys(TYPE_LABEL));
const isStr = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Ağdan gelen komutların şeklini doğrular; geçersizse hata metni döner. */
export function validateCommand(cmd: unknown): string | null {
  if (!isObj(cmd) || typeof cmd.type !== 'string') return 'Geçersiz komut.';
  const c = cmd as any;
  switch (c.type) {
    case 'next': case 'prev': case 'stop': case 'black': case 'logo': case 'mute': case 'dismissMissed':
      return null;
    case 'goto': return Number.isInteger(c.index) ? null : 'Geçersiz öğe.';
    case 'master': case 'bg': return isNum(c.value) ? null : 'Geçersiz seviye.';
    case 'mode': return c.mode === 'edit' || c.mode === 'live' ? null : 'Geçersiz mod.';
    case 'fire': case 'ended': return isStr(c.itemId, 64) ? null : 'Geçersiz öğe.';
    case 'position': return isStr(c.itemId, 64) && isNum(c.t) && isNum(c.dur) ? null : 'Geçersiz konum.';
    case 'removeItem': return isStr(c.id, 64) ? null : 'Geçersiz öğe.';
    case 'moveItem': return Number.isInteger(c.from) && Number.isInteger(c.to) ? null : 'Geçersiz taşıma.';
    case 'addItem':
      if (!isObj(c.item) || !isStr(c.item.id, 64) || !ITEM_TYPES.has(c.item.type as string)) return 'Geçersiz öğe.';
      return c.at === undefined || Number.isInteger(c.at) ? null : 'Geçersiz konum.';
    case 'updateItem': return isStr(c.id, 64) && isObj(c.patch) ? null : 'Geçersiz öğe güncellemesi.';
    default: return 'Bilinmeyen komut.';
  }
}

export interface Ctx { live: LiveState; ceremony: Ceremony }
export type Result = Ctx | { error: string };

export function initialLive(ceremonyId: string): LiveState {
  return {
    ceremonyId, mode: 'edit', index: -1, playing: false, cue: 0, override: null,
    muted: false, master: 1, bg: 0.6, stageOnline: false, remotes: 0,
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

function play(c: Ctx, index: number): Ctx {
  return {
    ...c,
    live: { ...c.live, index, playing: true, finished: undefined, cue: c.live.cue + 1, override: null, position: undefined, warn: undefined },
  };
}

function withItems(c: Ctx, items: Item[], index = c.live.index): Ctx {
  return { ceremony: { ...c.ceremony, items, updatedAt: Date.now() }, live: { ...c.live, index } };
}

/** Saf durum makinesi: tüm komutlar buradan geçer. */
export function reduce(c: Ctx, cmd: Command): Result {
  const { live, ceremony } = c;
  const items = ceremony.items;
  const last = items.length - 1;
  const editOnly = () => (live.mode === 'live' ? { error: 'Canlı modda akış değiştirilemez. Önce Düzenleme moduna geçin.' } : null);
  const invalid = validateCommand(cmd);
  if (invalid) return { error: invalid };

  switch (cmd.type) {
    case 'next':
      // Son öğede Sonraki, son öğeyi yeniden başlatmaz
      if (items.length === 0 || live.index >= last) return c;
      return play(c, live.index + 1);
    case 'prev':
      if (items.length === 0) return c;
      return play(c, Math.max(live.index - 1, 0));
    case 'goto':
      if (!Number.isInteger(cmd.index) || cmd.index < 0 || cmd.index > last) return { error: 'Geçersiz öğe.' };
      return play(c, cmd.index);
    case 'fire': {
      const i = items.findIndex(x => x.id === cmd.itemId);
      if (i < 0) return { error: 'Tetik öğesi bulunamadı.' };
      return { ...play(c, i), live: { ...play(c, i).live, missed: undefined } };
    }
    case 'stop':
      return { ...c, live: { ...live, playing: false, finished: undefined, position: undefined } };
    case 'black':
    case 'logo':
      return { ...c, live: { ...live, override: live.override === cmd.type ? null : cmd.type } };
    case 'mute':
      return { ...c, live: { ...live, muted: !live.muted } };
    case 'master':
      return { ...c, live: { ...live, master: clamp01(cmd.value) } };
    case 'bg':
      return { ...c, live: { ...live, bg: clamp01(cmd.value) } };
    case 'mode':
      return { ...c, live: { ...live, mode: cmd.mode, warn: undefined, missed: cmd.mode === 'edit' ? undefined : live.missed } };
    case 'dismissMissed':
      return { ...c, live: { ...live, missed: undefined } };
    case 'addItem': {
      const e = editOnly(); if (e) return e;
      const at = cmd.at === undefined ? items.length : Math.max(0, Math.min(cmd.at, items.length));
      // Eksik alanlar türün varsayılanlarıyla doldurulur
      const { id: _drop, ...defaults } = defaultItem(cmd.item.type as ItemType);
      const item: Item = { ...defaults, ...cmd.item, title: typeof cmd.item.title === 'string' ? cmd.item.title : defaults.title };
      const next = [...items.slice(0, at), item, ...items.slice(at)];
      return withItems(c, next, live.index >= at && live.index >= 0 ? live.index + 1 : live.index);
    }
    case 'updateItem': {
      const i = items.findIndex(x => x.id === cmd.id);
      if (i < 0) return { error: 'Öğe bulunamadı.' };
      const next = items.slice();
      const { type: _t, ...patch } = cmd.patch as Partial<Item>; // tür ve kimlik değiştirilemez
      next[i] = { ...items[i], ...patch, id: items[i].id };
      return withItems(c, next);
    }
    case 'removeItem': {
      const e = editOnly(); if (e) return e;
      const i = items.findIndex(x => x.id === cmd.id);
      if (i < 0) return { error: 'Öğe bulunamadı.' };
      const next = items.filter(x => x.id !== cmd.id);
      let idx = live.index;
      if (i < idx) idx -= 1;
      else if (i === idx) idx = Math.min(idx, next.length - 1);
      return withItems(c, next, idx);
    }
    case 'moveItem': {
      const e = editOnly(); if (e) return e;
      const { from, to } = cmd;
      if (from < 0 || from > last || to < 0 || to > last) return { error: 'Geçersiz taşıma.' };
      const next = items.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      const playingId = items[live.index]?.id;
      const idx = playingId ? next.findIndex(x => x.id === playingId) : live.index;
      return withItems(c, next, idx);
    }
    case 'position':
      if (items[live.index]?.id !== cmd.itemId) return c;
      return { ...c, live: { ...live, position: { itemId: cmd.itemId, t: cmd.t, dur: cmd.dur } } };
    case 'ended': {
      const cur = items[live.index];
      if (!cur || cur.id !== cmd.itemId) return c;
      if (cur.autoNext && live.index < last) return play(c, live.index + 1);
      // Öğede bekle: sahne son kareyi tutar, fon müziği politikası değişmez
      return { ...c, live: { ...live, finished: true } };
    }
    default:
      return { error: 'Bilinmeyen komut.' };
  }
}

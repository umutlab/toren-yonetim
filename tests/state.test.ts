import { describe, it, expect } from 'vitest';
import { reduce, initialLive, type Ctx } from '../server/state';
import { bgPolicy, defaultItem } from '../server/policy';
import type { Ceremony, Item } from '../shared/types';

function ceremony(items: Item[]): Ceremony {
  return { id: 'c1', name: 'Test', items, bgPlaylist: [], bgShuffle: false, updatedAt: 0 };
}
function ctx(items: Item[], mode: 'edit' | 'live' = 'live', index = -1): Ctx {
  return { ceremony: ceremony(items), live: { ...initialLive('c1'), mode, index } };
}
function ok(r: ReturnType<typeof reduce>): Ctx {
  if ('error' in r) throw new Error(r.error);
  return r;
}
const three = () => [defaultItem('logo', 'A'), defaultItem('text', 'B'), defaultItem('video', 'C')];

describe('reduce: gezinme', () => {
  it('boş akışta next index -1 bırakır', () => {
    expect(ok(reduce(ctx([]), { type: 'next' })).live.index).toBe(-1);
  });
  it('next bir sonraki öğeye geçer, oynatır ve override temizler', () => {
    const c = ctx(three(), 'live', 0);
    c.live.override = 'black';
    const r = ok(reduce(c, { type: 'next' }));
    expect(r.live.index).toBe(1);
    expect(r.live.playing).toBe(true);
    expect(r.live.override).toBeNull();
    expect(r.live.cue).toBe(c.live.cue + 1);
  });
  it('son öğede next sınırda kalır', () => {
    expect(ok(reduce(ctx(three(), 'live', 2), { type: 'next' })).live.index).toBe(2);
  });
  it('ilk öğede prev 0 da kalır', () => {
    expect(ok(reduce(ctx(three(), 'live', 0), { type: 'prev' })).live.index).toBe(0);
  });
  it('goto aralık dışını reddeder', () => {
    expect('error' in reduce(ctx(three()), { type: 'goto', index: 9 })).toBe(true);
  });
  it('stop oynatmayı durdurur', () => {
    const r = ok(reduce(ctx(three(), 'live', 1), { type: 'stop' }));
    expect(r.live.playing).toBe(false);
  });
});

describe('reduce: acil tuşlar', () => {
  it('black iki kez basılınca kapanır', () => {
    const a = ok(reduce(ctx(three()), { type: 'black' }));
    expect(a.live.override).toBe('black');
    expect(ok(reduce(a, { type: 'black' })).live.override).toBeNull();
  });
  it('logo black yerine geçer', () => {
    const a = ok(reduce(ctx(three()), { type: 'black' }));
    expect(ok(reduce(a, { type: 'logo' })).live.override).toBe('logo');
  });
  it('mute aç/kapa', () => {
    const a = ok(reduce(ctx(three()), { type: 'mute' }));
    expect(a.live.muted).toBe(true);
    expect(ok(reduce(a, { type: 'mute' })).live.muted).toBe(false);
  });
  it('master 0..1 aralığına kırpılır', () => {
    expect(ok(reduce(ctx(three()), { type: 'master', value: 4 })).live.master).toBe(1);
    expect(ok(reduce(ctx(three()), { type: 'master', value: -1 })).live.master).toBe(0);
  });
});

describe('reduce: düzenleme kilidi', () => {
  it('canlı modda removeItem reddedilir', () => {
    const items = three();
    expect('error' in reduce(ctx(items, 'live'), { type: 'removeItem', id: items[0].id })).toBe(true);
  });
  it('düzenleme modunda removeItem siler', () => {
    const items = three();
    const r = ok(reduce(ctx(items, 'edit'), { type: 'removeItem', id: items[0].id }));
    expect(r.ceremony.items.map(i => i.title)).toEqual(['B', 'C']);
  });
  it('oynayan öğeden önceki öğe silinince index kayar', () => {
    const items = three();
    const r = ok(reduce(ctx(items, 'edit', 2), { type: 'removeItem', id: items[0].id }));
    expect(r.live.index).toBe(1);
  });
  it('moveItem sırayı değiştirir ve oynayan öğeyi takip eder', () => {
    const r = ok(reduce(ctx(three(), 'edit', 0), { type: 'moveItem', from: 0, to: 2 }));
    expect(r.ceremony.items.map(i => i.title)).toEqual(['B', 'C', 'A']);
    expect(r.live.index).toBe(2);
  });
  it('addItem verilen konuma ekler', () => {
    const r = ok(reduce(ctx(three(), 'edit'), { type: 'addItem', item: defaultItem('image', 'X'), at: 1 }));
    expect(r.ceremony.items.map(i => i.title)).toEqual(['A', 'X', 'B', 'C']);
  });
  it('canlı modda updateItem metin alanını günceller', () => {
    const items = three();
    const r = ok(reduce(ctx(items, 'live'), { type: 'updateItem', id: items[1].id, patch: { title: 'Yeni' } }));
    expect(r.ceremony.items[1].title).toBe('Yeni');
  });
});

describe('reduce: sahne olayları', () => {
  it('ended + autoNext sonraki öğeye geçer', () => {
    const items = three();
    items[1].autoNext = true;
    const r = ok(reduce(ctx(items, 'live', 1), { type: 'ended', itemId: items[1].id }));
    expect(r.live.index).toBe(2);
  });
  it('ended autoNext yoksa öğede bekler (logo/fon müziği geri gelmez)', () => {
    const items = three();
    const c = ctx(items, 'live', 1);
    c.live.playing = true;
    const r = ok(reduce(c, { type: 'ended', itemId: items[1].id }));
    expect(r.live.index).toBe(1);
    expect(r.live.playing).toBe(true);
    expect(r.live.finished).toBe(true);
  });
  it('bitmiş öğeden next sonrakine geçer ve finished temizlenir', () => {
    const items = three();
    const a = ok(reduce(ctx(items, 'live', 1), { type: 'ended', itemId: items[1].id }));
    const b = ok(reduce(a, { type: 'next' }));
    expect(b.live.index).toBe(2);
    expect(b.live.finished).toBeFalsy();
  });
  it('son öğede next aynı öğeyi yeniden başlatmaz', () => {
    const c = ctx(three(), 'live', 2);
    expect(ok(reduce(c, { type: 'next' })).live.cue).toBe(c.live.cue);
  });
  it('eski öğenin ended olayı yok sayılır', () => {
    const items = three();
    items[0].autoNext = true;
    const r = ok(reduce(ctx(items, 'live', 1), { type: 'ended', itemId: items[0].id }));
    expect(r.live.index).toBe(1);
  });
  it('fire tetik öğesine atlar', () => {
    const items = three();
    const r = ok(reduce(ctx(items, 'live', 0), { type: 'fire', itemId: items[2].id }));
    expect(r.live.index).toBe(2);
    expect(r.live.playing).toBe(true);
  });
});

describe('reduce: geçersiz komutlar', () => {
  it('bilinmeyen komut hata döner (çökmez)', () => {
    expect('error' in reduce(ctx(three()), { type: 'yok' } as any)).toBe(true);
  });
  it('item olmadan addItem reddedilir', () => {
    expect('error' in reduce(ctx(three(), 'edit'), { type: 'addItem' } as any)).toBe(true);
  });
  it('geçersiz türde öğe reddedilir', () => {
    expect('error' in reduce(ctx(three(), 'edit'), { type: 'addItem', item: { id: 'x', type: 'virus' } } as any)).toBe(true);
  });
  it('nesne olmayan patch reddedilir', () => {
    const items = three();
    expect('error' in reduce(ctx(items, 'edit'), { type: 'updateItem', id: items[0].id, patch: 'x' } as any)).toBe(true);
  });
  it('sayı olmayan master reddedilir', () => {
    expect('error' in reduce(ctx(three()), { type: 'master', value: 'çok' } as any)).toBe(true);
  });
});

describe('bgPolicy', () => {
  it('İstiklal Marşı ayar ne olursa olsun stop', () => {
    expect(bgPolicy({ ...defaultItem('anthem'), bg: 'play' })).toBe('stop');
  });
  it('Saygı duruşu ayar ne olursa olsun stop', () => {
    expect(bgPolicy({ ...defaultItem('silence'), bg: 'duck' })).toBe('stop');
  });
  it('yazı kartı varsayılan duck', () => {
    expect(bgPolicy(defaultItem('text'))).toBe('duck');
  });
  it('logo varsayılan play, video varsayılan stop', () => {
    expect(bgPolicy(defaultItem('logo'))).toBe('play');
    expect(bgPolicy(defaultItem('video'))).toBe('stop');
  });
  it('görsel öğede kullanıcı ayarı geçerli', () => {
    expect(bgPolicy({ ...defaultItem('image'), bg: 'stop' })).toBe('stop');
  });
});

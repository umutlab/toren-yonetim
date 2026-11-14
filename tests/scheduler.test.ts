import { describe, it, expect } from 'vitest';
import { checkTriggers } from '../server/scheduler';
import { initialLive } from '../server/state';
import { defaultItem } from '../server/policy';
import type { Ceremony } from '../shared/types';

const day = (h: number, m: number, s = 0) => new Date(2026, 10, 10, h, m, s);
function setup(trigger: { time: string; date?: string }, mode: 'edit' | 'live' = 'live') {
  const item = { ...defaultItem('silence'), trigger };
  const c: Ceremony = { id: 'c', name: 'n', items: [defaultItem('logo'), item], bgPlaylist: [], bgShuffle: false, updatedAt: 0 };
  return { c, live: { ...initialLive('c'), mode }, id: item.id };
}

describe('checkTriggers', () => {
  it('düzenleme modunda hiçbir şey yapmaz', () => {
    const { c, live } = setup({ time: '09:05' }, 'edit');
    expect(checkTriggers(c, live, day(9, 5, 1), new Set())).toEqual({});
  });
  it('10 sn kala uyarı verir', () => {
    const { c, live, id } = setup({ time: '09:05' });
    expect(checkTriggers(c, live, day(9, 4, 52), new Set())).toEqual({ warn: { itemId: id, secondsLeft: 8 } });
  });
  it('11 sn kala uyarı vermez', () => {
    const { c, live } = setup({ time: '09:05' });
    expect(checkTriggers(c, live, day(9, 4, 49), new Set())).toEqual({});
  });
  it('saatinde tetikler', () => {
    const { c, live, id } = setup({ time: '09:05' });
    expect(checkTriggers(c, live, day(9, 5, 1), new Set()).fire).toBe(id);
  });
  it('geçmiş saati kaçırılmış olarak bildirir, çalmaz', () => {
    const { c, live, id } = setup({ time: '09:05' });
    const r = checkTriggers(c, live, day(9, 30), new Set());
    expect(r.fire).toBeUndefined();
    expect(r.missed).toBe(id);
  });
  it('başka tarihli tetik bugün tetiklenmez', () => {
    const { c, live } = setup({ time: '09:05', date: '2026-11-11' });
    expect(checkTriggers(c, live, day(9, 5, 1), new Set())).toEqual({});
  });
  it('aynı tarihli tetik tetiklenir', () => {
    const { c, live, id } = setup({ time: '09:05', date: '2026-11-10' });
    expect(checkTriggers(c, live, day(9, 5, 0), new Set()).fire).toBe(id);
  });
  it('görevli öğeyi elle başlattıysa tetik yeniden başlatmaz', () => {
    const { c, live } = setup({ time: '09:05' });
    const playing = { ...live, index: 1, playing: true };
    expect(checkTriggers(c, playing, day(9, 5, 1), new Set())).toEqual({});
  });
  it('akışta geçilmiş öğe için kaçırıldı sorulmaz', () => {
    const { c, live } = setup({ time: '09:05' });
    c.items.push({ ...c.items[0], id: 'son' });
    const later = { ...live, index: 2, playing: true };
    expect(checkTriggers(c, later, day(9, 30), new Set())).toEqual({});
  });
  it('daha önce tetiklenen tekrar tetiklenmez ve kaçırılmış sayılmaz', () => {
    const { c, live, id } = setup({ time: '09:05' });
    expect(checkTriggers(c, live, day(9, 5, 1), new Set([id]))).toEqual({});
    expect(checkTriggers(c, live, day(9, 30), new Set([id]))).toEqual({});
  });
});

import { nanoid } from 'nanoid';
import type { BgMode, Item, ItemType } from '../shared/types';

const DEFAULT_BG: Record<ItemType, BgMode> = {
  anthem: 'stop', silence: 'stop', video: 'stop', audio: 'stop', camera: 'stop',
  text: 'duck',
  logo: 'play', image: 'play', countdown: 'play', clock: 'play', wait: 'play', black: 'play',
};

/** İstiklal Marşı ve Saygı Duruşu sırasında fon müziği hiçbir koşulda çalmaz. */
export function bgPolicy(item: Item): BgMode {
  if (item.type === 'anthem' || item.type === 'silence') return 'stop';
  return item.bg ?? DEFAULT_BG[item.type];
}

export const TYPE_LABEL: Record<ItemType, string> = {
  video: 'Video', audio: 'Ses', image: 'Görsel', text: 'Yazı kartı', countdown: 'Geri sayım',
  clock: 'Saat', logo: 'Logo', black: 'Siyah ekran', camera: 'Kamera', silence: 'Saygı duruşu',
  anthem: 'İstiklal Marşı', wait: 'Bekleme',
};

export function defaultItem(type: ItemType, title?: string): Item {
  return {
    id: nanoid(10),
    type,
    title: title ?? TYPE_LABEL[type],
    gainOffsetDb: 0,
    fadeInMs: type === 'video' || type === 'audio' || type === 'anthem' ? 500 : 0,
    fadeOutMs: type === 'video' || type === 'audio' ? 800 : 0,
    loop: false,
    autoNext: false,
    durationSec: type === 'silence' ? 60 : type === 'countdown' ? 300 : type === 'wait' ? 10 : undefined,
  };
}

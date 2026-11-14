// Sunucu ve arayüzün paylaştığı veri tipleri.

export type ItemType =
  | 'video' | 'audio' | 'image' | 'text' | 'countdown' | 'clock'
  | 'logo' | 'black' | 'camera' | 'silence' | 'anthem' | 'wait';

export type BgMode = 'stop' | 'duck' | 'play';

export interface Trigger {
  time: string; // 'HH:MM'
  date?: string; // 'YYYY-MM-DD' (yoksa bugün)
}

export interface Item {
  id: string;
  type: ItemType;
  title: string;
  subtitle?: string;
  mediaId?: string;
  durationSec?: number; // countdown / wait / silence / image için
  gainOffsetDb: number; // otomatik kazanca eklenen elle ayar
  fadeInMs: number;
  fadeOutMs: number;
  loop: boolean;
  autoNext: boolean;
  trigger?: Trigger;
  bg?: BgMode;
}

export interface Ceremony {
  id: string;
  name: string;
  items: Item[];
  bgPlaylist: string[]; // media id
  bgShuffle: boolean;
  logoMediaId?: string;
  updatedAt: number;
}

export type MediaKind = 'video' | 'audio' | 'image';
export type MediaStatus = 'analyzing' | 'converting' | 'ready' | 'error';

export interface Media {
  id: string;
  originalName: string;
  file: string; // media/ altındaki dosya adı
  kind: MediaKind;
  status: MediaStatus;
  progress?: number; // 0..1 dönüştürme
  durationSec?: number;
  width?: number;
  height?: number;
  lufs?: number | null;
  gainDb: number;
  thumb?: string; // media/ altındaki küçük resim
  error?: string;
  addedAt: number;
}

export interface LiveState {
  ceremonyId: string;
  mode: 'edit' | 'live';
  index: number; // -1 = başlamadı
  playing: boolean;
  finished?: boolean; // öğe kendiliğinden bitti, görevlinin Sonraki'sini bekliyor
  cue: number; // her başlatmada artar
  override: null | 'black' | 'logo';
  muted: boolean;
  master: number; // 0..1
  bg: number; // 0..1 fon müziği seviyesi
  position?: { itemId: string; t: number; dur: number };
  warn?: { itemId: string; secondsLeft: number };
  missed?: string; // kaçırılan tetik öğesi
  stageOnline: boolean;
  remotes: number;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  items: Omit<Item, 'id'>[];
}

export type Command =
  | { type: 'next' } | { type: 'prev' } | { type: 'goto'; index: number } | { type: 'stop' }
  | { type: 'black' } | { type: 'logo' } | { type: 'mute' }
  | { type: 'master'; value: number } | { type: 'bg'; value: number }
  | { type: 'mode'; mode: 'edit' | 'live' }
  | { type: 'fire'; itemId: string } | { type: 'dismissMissed' }
  | { type: 'addItem'; item: Item; at?: number }
  | { type: 'updateItem'; id: string; patch: Partial<Omit<Item, 'id'>> }
  | { type: 'removeItem'; id: string }
  | { type: 'moveItem'; from: number; to: number }
  | { type: 'position'; itemId: string; t: number; dur: number }
  | { type: 'ended'; itemId: string };

export interface SyncMsg {
  type: 'sync';
  live: LiveState;
  ceremony: Ceremony;
  ceremonies: { id: string; name: string; updatedAt: number }[];
  media: Media[];
}
export type ServerMsg = SyncMsg | { type: 'error'; message: string } | { type: 'live'; live: LiveState };
